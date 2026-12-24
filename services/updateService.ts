import * as FileSystem from 'expo-file-system';
import * as IntentLauncher from 'expo-intent-launcher';
import Toast from 'react-native-toast-message';
import { version as currentVersion } from '../package.json';
import { UPDATE_CONFIG } from '../constants/UpdateConfig';

import Logger from '@/utils/Logger';
import { Platform } from 'react-native';

const logger = Logger.withTag('UpdateService');

interface VersionInfo {
  version: string;
  downloadUrl: string;
  upstreamVersion?: string;
}

interface CheckVersionOptions {
  silent?: boolean;
}

const ANDROID_MIME_TYPE = 'application/vnd.android.package-archive';

// Android Intent flags
const FLAG_ACTIVITY_NEW_TASK = 0x10000000;
const FLAG_GRANT_READ_URI_PERMISSION = 0x00000001;

function withCacheBust(url: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}_=${Date.now()}`;
}

async function fetchWithTimeout(url: string, timeoutMs: number): Promise<Response> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { signal: controller.signal });
  } finally {
    clearTimeout(timeoutId);
  }
}

class UpdateService {
  private static instance: UpdateService;
  static getInstance(): UpdateService {
    if (!UpdateService.instance) {
      UpdateService.instance = new UpdateService();
    }
    return UpdateService.instance;
  }

  async checkVersion(options?: CheckVersionOptions): Promise<VersionInfo> {
    const silent = options?.silent ?? false;
    const maxRetries = 3;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        // 1. 當前 repo 版本為主（獨立逾時與防快取，避免被 upstream 拖垮）
        const responseGitHub = await fetchWithTimeout(
          withCacheBust(UPDATE_CONFIG.GITHUB_RAW_URL),
          10_000,
        );

        if (!responseGitHub.ok) {
          throw new Error(`GitHub HTTP ${responseGitHub.status}`);
        }

        const remotePackage = await responseGitHub.json();
        const remoteVersion = remotePackage.version as string;
        if (!remoteVersion) {
          throw new Error('GitHub package.json 缺少 version 欄位');
        }

        // 2. 官方 upstream 版本為輔（失敗只記 warn，不中斷更新檢查）
        let upstreamVersion = '';
        try {
          const responseUpstream = await fetchWithTimeout(
            withCacheBust(UPDATE_CONFIG.ORIONTV_ORG_GITHUB_RAW_URL),
            6_000,
          );
          if (responseUpstream.ok) {
            const upstreamPackage = await responseUpstream.json();
            upstreamVersion = upstreamPackage.version ?? '';
          } else {
            logger.warn(`upstream HTTP ${responseUpstream.status}`);
          }
        } catch (e) {
          logger.warn('獲取 upstream 版本失敗（已忽略，不影響主檢查）', e);
        }

        return {
          version: remoteVersion,
          downloadUrl: UPDATE_CONFIG.getDownloadUrl(remoteVersion),
          upstreamVersion,
        };
      } catch (e) {
        logger.warn(`checkVersion attempt ${attempt}/${maxRetries}`, e);
        if (attempt === maxRetries) {
          if (!silent) {
            Toast.show({
              type: 'error',
              text1: '检查更新失败',
              text2: '无法获取版本信息，请检查网络',
            });
          }
          throw e;
        }
        await new Promise(r => setTimeout(r, 2_000 * attempt));
      }
    }
    throw new Error('Unexpected');
  }

  private async cleanOldApkFiles(): Promise<void> {
    try {
      const dirUri = FileSystem.documentDirectory;
      if (!dirUri) throw new Error('Document directory is not available');

      const listing = await FileSystem.readDirectoryAsync(dirUri);
      const apkFiles = listing.filter(name => name.startsWith('OrionTV_v') && name.endsWith('.apk'));

      if (apkFiles.length <= 2) return;

      const sorted = apkFiles.sort((a, b) => {
        const numA = parseInt(a.replace(/[^0-9]/g, ''), 10);
        const numB = parseInt(b.replace(/[^0-9]/g, ''), 10);
        return numB - numA;
      });

      const stale = sorted.slice(2);
      for (const file of stale) {
        const path = `${dirUri}${file}`;
        try {
          await FileSystem.deleteAsync(path, { idempotent: true });
          logger.debug(`Deleted old APK: ${file}`);
        } catch (e) {
          logger.warn(`Failed to delete ${file}`, e);
        }
      }
    } catch (e) {
      logger.warn('cleanOldApkFiles error', e);
    }
  }

  async downloadApk(url: string, onProgress?: (percent: number) => void): Promise<string> {
    const maxRetries = 3;
    await this.cleanOldApkFiles();

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const timestamp = Date.now();
        const fileName = `OrionTV_v${timestamp}.apk`;
        const fileUri = `${FileSystem.documentDirectory}${fileName}`;

        const downloadResumable = FileSystem.createDownloadResumable(
          url,
          fileUri,
          {},
          progress => {
            if (onProgress && progress.totalBytesExpectedToWrite) {
              const percent = Math.floor(
                (progress.totalBytesWritten / progress.totalBytesExpectedToWrite) * 100,
              );
              onProgress(percent);
            }
          },
        );

        const result = await downloadResumable.downloadAsync();
        if (result && result.uri) {
          logger.debug(`APK downloaded to ${result.uri}`);
          return result.uri;
        } else {
          throw new Error('Download failed: No URI available');
        }
      } catch (e) {
        logger.warn(`downloadApk attempt ${attempt}/${maxRetries}`, e);
        if (attempt === maxRetries) {
          Toast.show({
            type: 'error',
            text1: '下载失败',
            text2: 'APK 下载出现错误，请检查网络',
          });
          throw e;
        }
        await new Promise(r => setTimeout(r, 3_000 * attempt));
      }
    }
    // 同上，理論不會到這裡
    throw new Error('Download failed');
  }

  /** --------------------------------------------------------------
   *  4️⃣ 安装 APK（只在 Android 可用，使用 expo-intent-launcher）
   * --------------------------------------------------------------- */
  async installApk(fileUri: string): Promise<void> {
    // ① 先确认文件存在
    const exists = await FileSystem.getInfoAsync(fileUri);
    if (!exists.exists) {
      throw new Error(`APK not found at ${fileUri}`);
    }

    // ② 把 file:// 转成 content://，Expo‑FileSystem 已经实现了 FileProvider
    const contentUri = await FileSystem.getContentUriAsync(fileUri);

    // ③ 只在 Android 里执行
    if (Platform.OS === 'android') {
      try {
        //const flags = FLAG_ACTIVITY_NEW_TASK | FLAG_GRANT_READ_URI_PERMISSION;
        const flags = 1 | 0x00000010;   // 1 | 16
        await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
          data: contentUri,
          type: ANDROID_MIME_TYPE,
          flags,
        });
      } catch (e: any) {
        if (e.message?.includes('Activity not found')) {
          Toast.show({
            type: 'error',
            text1: '安装失败',
            text2: '系统没有找到可以打开 APK 的应用，请检查系统设置',
          });
        } else if (e.message?.includes('permission')) {
          Toast.show({
            type: 'error',
            text1: '安装失败',
            text2: '请在设置里允许“未知来源”安装',
          });
        } else {
          Toast.show({
            type: 'error',
            text1: '安装失败',
            text2: '未知错误，请稍后重试',
          });
        }
        throw e;
      }
    } else {
      // iOS 设备不支持直接安装 APK
      Toast.show({
        type: 'error',
        text1: '安装失败',
        text2: 'iOS 设备无法直接安装 APK',
      });
      throw new Error('APK install not supported on iOS');
    }
  }

  /** --------------------------------------------------------------
   *  5️⃣ 版本比对工具
   * --------------------------------------------------------------- */
  compareVersions(v1: string, v2: string): number {
    const parseParts = (v: string) =>
      v.split('.').map(part => {
        const match = part.match(/\d+/);
        return match ? parseInt(match[0], 10) : 0;
      });

    const p1 = parseParts(v1);
    const p2 = parseParts(v2);
    for (let i = 0; i < Math.max(p1.length, p2.length); i++) {
      const n1 = p1[i] ?? 0;
      const n2 = p2[i] ?? 0;
      if (n1 > n2) return 1;
      if (n1 < n2) return -1;
    }
    return 0;
  }

  getCurrentVersion(): string {
    return currentVersion;
  }

  isUpdateAvailable(remoteVersion: string): boolean {
    return this.compareVersions(remoteVersion, currentVersion) > 0;
  }
}

/* 单例导出 */
export default UpdateService.getInstance();