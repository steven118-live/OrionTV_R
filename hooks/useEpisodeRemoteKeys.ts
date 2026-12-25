// hooks/useEpisodeRemoteKeys.ts
import { useEffect, useRef } from "react";
import { Platform, useTVEventHandler } from "react-native";

interface EpisodeKeyOptions {
  enabled: boolean;          // 例如：播放器已掛載、且沒有開選集/設定 Modal
  isControlsVisible: boolean; // 若控制列開著，通常讓焦點先走控制列
  canPrev: boolean;
  canNext: boolean;
  onPrevEpisode: () => void;
  onNextEpisode: () => void;
}

export function useEpisodeRemoteKeys({
  enabled,
  isControlsVisible,
  canPrev,
  canNext,
  onPrevEpisode,
  onNextEpisode,
}: EpisodeKeyOptions) {
  const lastTriggerRef = useRef<number>(0);

  const triggerWithCooldown = (fn: () => void) => {
    const now = Date.now();
    if (now - lastTriggerRef.current < 350) return; // 防連按切集
    lastTriggerRef.current = now;
    fn();
  };

  useTVEventHandler((evt: { eventType?: string }) => {
    if (!enabled || !Platform.isTV) return;
    if (isControlsVisible) return; // 控制列顯示時不攔截上下鍵，避免卡住焦點

    const type = (evt?.eventType || "").toLowerCase();

    // 依你的遙控器手感二選一：
    // 方案 A：上下鍵切集（若原本上下鍵不是調音量/亮度）
    if (type === "up" || type === "arrowup") {
      if (canPrev) triggerWithCooldown(onPrevEpisode);
    } else if (type === "down" || type === "arrowdown") {
      if (canNext) triggerWithCooldown(onNextEpisode);
    }

    // 方案 B：媒體鍵切集（可與方案 A 並存）
    if (type === "mediaprevious" || type === "trackprevious") {
      if (canPrev) triggerWithCooldown(onPrevEpisode);
    } else if (type === "medianext" || type === "tracknext") {
      if (canNext) triggerWithCooldown(onNextEpisode);
    }
  });

  // 若有外接鍵盤（Web / TV 模擬器）可同步接 keydown
  useEffect(() => {
    if (!enabled || Platform.OS !== "web") return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isControlsVisible) return;
      if (e.key === "PageUp") {
        e.preventDefault();
        if (canPrev) triggerWithCooldown(onPrevEpisode);
      } else if (e.key === "PageDown") {
        e.preventDefault();
        if (canNext) triggerWithCooldown(onNextEpisode);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [enabled, isControlsVisible, canPrev, canNext, onPrevEpisode, onNextEpisode]);
}