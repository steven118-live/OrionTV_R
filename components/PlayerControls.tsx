import React from "react";
import { View, Text, StyleSheet, Pressable, useWindowDimensions } from "react-native";
import {
  Pause,
  Play,
  SkipForward,
  List,
  Tv,
  ArrowDownToDot,
  ArrowUpFromDot,
  Gauge,
  Maximize2,
  Minimize2,
} from "lucide-react-native";
import { ThemedText } from "@/components/ThemedText";
import { MediaButton } from "@/components/MediaButton";

import usePlayerStore from "@/stores/playerStore";
import useDetailStore from "@/stores/detailStore";
import { useSources } from "@/stores/sourceStore";

interface PlayerControlsProps {
  showControls: boolean;
  setShowControls: (show: boolean) => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export const PlayerControls: React.FC<PlayerControlsProps> = ({
  showControls,
  setShowControls,
  isFullscreen: isFullscreenProp,
  onToggleFullscreen,
}) => {
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const isCompact = width < 850; // 手機與多數平板橫向寬度下收斂間距與左右安全邊距

  const {
    currentEpisodeIndex,
    episodes,
    status,
    isSeeking,
    seekPosition,
    progressPosition,
    playbackRate,
    togglePlayPause,
    playEpisode,
    setShowEpisodeModal,
    setShowSourceModal,
    setShowSpeedModal,
    setIntroEndTime,
    setOutroStartTime,
    introEndTime,
    outroStartTime,
  } = usePlayerStore();

  // 若 playerStore 已有 isFullscreen / toggleFullscreen，作為外部 prop 未傳入時的備援
  const storeIsFullscreen = usePlayerStore((state: any) => Boolean(state.isFullscreen));
  const storeToggleFullscreen = usePlayerStore(
    (state: any) => state.toggleFullscreen as (() => void) | undefined
  );

  const isFullscreen = isFullscreenProp !== undefined ? isFullscreenProp : storeIsFullscreen;
  const toggleFullscreenHandler = onToggleFullscreen || storeToggleFullscreen;

  const { detail } = useDetailStore();
  const resources = useSources();

  const videoTitle = detail?.title || "";
  const currentEpisode = episodes[currentEpisodeIndex];
  const currentEpisodeTitle = currentEpisode?.title;
  const currentSource = resources.find((r) => r.source === detail?.source);
  const currentSourceName = currentSource?.source_name;
  const hasNextEpisode = currentEpisodeIndex < (episodes.length || 0) - 1;

  const formatTime = (milliseconds: number) => {
    if (!milliseconds) return "00:00";
    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${minutes.toString().padStart(2, "0")}:${seconds.toString().padStart(2, "0")}`;
  };

  const onPlayNextEpisode = () => {
    if (hasNextEpisode) {
      playEpisode(currentEpisodeIndex + 1);
    }
  };

  const handleToggleFullscreen = () => {
    if (toggleFullscreenHandler) {
      toggleFullscreenHandler();
    } else {
      setShowControls(false);
    }
  };

  const iconSize = isCompact ? 20 : 24;

  return (
    <View
      style={[
        styles.controlsOverlay,
        {
          paddingHorizontal: isCompact ? 32 : 20,
          paddingVertical: isCompact ? 14 : 20,
        },
      ]}
    >
      <View style={styles.topControls}>
        <Text
          style={[styles.controlTitle, isCompact && { fontSize: 14 }]}
          numberOfLines={1}
        >
          {videoTitle} {currentEpisodeTitle ? `- ${currentEpisodeTitle}` : ""}{" "}
          {currentSourceName ? `(${currentSourceName})` : ""}
        </Text>
      </View>

      <View style={styles.bottomControlsContainer}>
        <View style={styles.progressBarContainer}>
          <View style={styles.progressBarBackground} />
          <View
            style={[
              styles.progressBarFilled,
              {
                width: `${(isSeeking ? seekPosition : progressPosition) * 100}%`,
              },
            ]}
          />
          <Pressable style={styles.progressBarTouchable} />
        </View>

        <ThemedText style={{ color: "white", marginTop: 5, fontSize: isCompact ? 12 : 14 }}>
          {status?.isLoaded
            ? `${formatTime(status.positionMillis)} / ${formatTime(status.durationMillis || 0)}`
            : "00:00 / 00:00"}
        </ThemedText>

        <View
          style={[
            styles.bottomControls,
            {
              gap: isCompact ? 6 : 10,
              marginTop: isCompact ? 10 : 15,
            },
          ]}
        >
          <MediaButton onPress={setIntroEndTime} timeLabel={introEndTime ? formatTime(introEndTime) : undefined}>
            <ArrowDownToDot color="white" size={iconSize} />
          </MediaButton>

          <MediaButton onPress={togglePlayPause} hasTVPreferredFocus={showControls}>
            {status?.isLoaded && status.isPlaying ? (
              <Pause color="white" size={iconSize} />
            ) : (
              <Play color="white" size={iconSize} />
            )}
          </MediaButton>

          <MediaButton onPress={onPlayNextEpisode} disabled={!hasNextEpisode}>
            <SkipForward color={hasNextEpisode ? "white" : "#666"} size={iconSize} />
          </MediaButton>

          <MediaButton onPress={setOutroStartTime} timeLabel={outroStartTime ? formatTime(outroStartTime) : undefined}>
            <ArrowUpFromDot color="white" size={iconSize} />
          </MediaButton>

          <MediaButton onPress={() => setShowEpisodeModal(true)}>
            <List color="white" size={iconSize} />
          </MediaButton>

          <MediaButton
            onPress={() => setShowSpeedModal(true)}
            timeLabel={playbackRate !== 1.0 ? `${playbackRate}x` : undefined}
          >
            <Gauge color="white" size={iconSize} />
          </MediaButton>

          <MediaButton onPress={() => setShowSourceModal(true)}>
            <Tv color="white" size={iconSize} />
          </MediaButton>

          {toggleFullscreenHandler && (
            <MediaButton onPress={handleToggleFullscreen}>
              {isFullscreen || isLandscape ? (
                <Minimize2 color="white" size={iconSize} />
              ) : (
                <Maximize2 color="white" size={iconSize} />
              )}
            </MediaButton>
          )}
        </View>
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  controlsOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "rgba(0, 0, 0, 0.4)",
    justifyContent: "space-between",
    padding: 20,
  },
  topControls: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  controlTitle: {
    color: "white",
    fontSize: 16,
    fontWeight: "bold",
    flex: 1,
    textAlign: "center",
    marginHorizontal: 10,
  },
  bottomControlsContainer: {
    width: "100%",
    alignItems: "center",
  },
  bottomControls: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 10,
    flexWrap: "wrap",
    marginTop: 15,
  },
  progressBarContainer: {
    width: "100%",
    height: 8,
    position: "relative",
    marginTop: 10,
  },
  progressBarBackground: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 8,
    backgroundColor: "rgba(255, 255, 255, 0.3)",
    borderRadius: 4,
  },
  progressBarFilled: {
    position: "absolute",
    left: 0,
    height: 8,
    backgroundColor: "#fff",
    borderRadius: 4,
  },
  progressBarTouchable: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 30,
    top: -10,
    zIndex: 10,
  },
  controlButton: {
    padding: 10,
    flexDirection: "row",
    alignItems: "center",
  },
  topRightContainer: {
    padding: 10,
    alignItems: "center",
    justifyContent: "center",
    minWidth: 44,
  },
  resolutionText: {
    color: "white",
    fontSize: 16,
    fontWeight: "bold",
    backgroundColor: "rgba(0,0,0,0.5)",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
});