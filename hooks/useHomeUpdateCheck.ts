import { useUpdateStore } from "@/stores/updateStore";

let hasCheckedOnHomeInit = false;
let inflightCheck: Promise<void> | null = null;

/**
 * 首頁初始化完成後只執行一次靜默檢查，不重複打 API。
 * 完全沿用 updateStore.checkForUpdate(true) 原本的實作。
 */
export async function checkForUpdateOnceAfterInit(): Promise<void> {
  if (hasCheckedOnHomeInit) return;
  if (inflightCheck) return inflightCheck;

  hasCheckedOnHomeInit = true;
  inflightCheck = (async () => {
    try {
      const { checkForUpdate } = useUpdateStore.getState();
      await checkForUpdate(true);
    } catch (err) {
      console.warn("[Update] 首頁初始化後靜默檢查失敗", err);
    } finally {
      inflightCheck = null;
    }
  })();

  return inflightCheck;
}