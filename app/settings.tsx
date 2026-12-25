import React, { useState, useEffect, useRef, useMemo, useCallback } from "react";
import { View, StyleSheet, Alert, Platform, useTVEventHandler } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Toast from "react-native-toast-message";
import { KeyboardAwareScrollView } from "react-native-keyboard-aware-scroll-view";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { StyledButton } from "@/components/StyledButton";
import { useThemeColor } from "@/hooks/useThemeColor";
import { useSettingsStore } from "@/stores/settingsStore";
import { useRemoteControlStore } from "@/stores/remoteControlStore";
import { APIConfigSection } from "@/components/settings/APIConfigSection";
import { LiveStreamSection } from "@/components/settings/LiveStreamSection";
import { RemoteInputSection } from "@/components/settings/RemoteInputSection";
import { UpdateSection } from "@/components/settings/UpdateSection";
import { UIHeaderAutoHideSection } from "@/components/settings/UIHeaderAutoHideSection";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { getCommonResponsiveStyles } from "@/utils/ResponsiveStyles";
import ResponsiveNavigation from "@/components/navigation/ResponsiveNavigation";
import ResponsiveHeader from "@/components/navigation/ResponsiveHeader";
import { DeviceUtils } from "@/utils/DeviceUtils";
import { useUIStore, AIMode } from "@/stores/uiStore";

type SectionItem = {
  key: string;
  sectionId: string;
  render: (onSectionFocus: () => void) => React.ReactElement;
};

export default function SettingsScreen() {
  const { loadSettings, saveSettings, setApiBaseUrl, setM3uUrl } = useSettingsStore();
  const { lastMessage, targetPage, clearMessage } = useRemoteControlStore();
  const backgroundColor = useThemeColor({}, "background");
  const insets = useSafeAreaInsets();

  // 响应式布局配置
  const responsiveConfig = useResponsiveLayout();
  const commonStyles = getCommonResponsiveStyles(responsiveConfig);
  const { deviceType, spacing } = responsiveConfig;

  const [hasChanges, setHasChanges] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [currentFocusIndex, setCurrentFocusIndex] = useState(0);
  const [currentSection, setCurrentSection] = useState<string | null>("ui-header-hide");
  const saveButtonRef = useRef<any>(null);
  const apiSectionRef = useRef<any>(null);
  const liveStreamSectionRef = useRef<any>(null);

  const { aiMode, setAIMode, showPlayerClock, togglePlayerClock } = useUIStore();

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const markAsChanged = useCallback(() => {
    setHasChanges(true);
  }, []);

  const handleRemoteInput = useCallback(
    (message: string) => {
      if (currentSection === "api" && apiSectionRef.current) {
        setApiBaseUrl(message);
        markAsChanged();
      } else if (currentSection === "livestream" && liveStreamSectionRef.current) {
        setM3uUrl(message);
        markAsChanged();
      }
    },
    [currentSection, setApiBaseUrl, setM3uUrl, markAsChanged]
  );

  useEffect(() => {
    if (!lastMessage || targetPage) return;
    const realMessage = lastMessage.split("_")[0];
    handleRemoteInput(realMessage);
    clearMessage(); // Clear the message after processing
  }, [lastMessage, targetPage, handleRemoteInput, clearMessage]);

  const handleSave = async () => {
    setIsLoading(true);
    try {
      await saveSettings();
      setHasChanges(false);
      Toast.show({
        type: "success",
        text1: "保存成功",
      });
    } catch {
      Alert.alert("错误", "保存设置失败");
    } finally {
      setIsLoading(false);
    }
  };

  const sections = useMemo<SectionItem[]>(() => {
    const list: (SectionItem | null)[] = [
      // 1. 自動隱藏頂部欄
      {
        key: "ui-header-auto-hide",
        sectionId: "ui-header-hide",
        render: (onSectionFocus) => (
          <UIHeaderAutoHideSection
            onChanged={markAsChanged}
            onFocus={onSectionFocus}
          />
        ),
      },

      // 2. 播放時顯示時間（即時生效）
      {
        key: "player-clock",
        sectionId: "player-clock",
        render: () => (
          <View style={{ marginBottom: spacing }}>
            <ThemedText style={{ color: "#fff", fontSize: 18, marginBottom: spacing / 2 }}>
              播放時顯示時間（即時生效）
            </ThemedText>
            <View style={{ flexDirection: "row", alignItems: "center", gap: spacing, flexWrap: "wrap" }}>
              <StyledButton
                text={showPlayerClock ? "已開啟 (On)" : "已關閉 (Off)"}
                variant={showPlayerClock ? "primary" : "ghost"}
                style={{
                  backgroundColor: showPlayerClock ? "#4CAF50" : undefined,
                  minWidth: 140,
                }}
                onPress={togglePlayerClock}
              />
              <ThemedText style={{ color: "#aaa", fontSize: 13 }}>
                {showPlayerClock
                  ? "播放影片時將於右上角顯示目前時間"
                  : "播放影片時不顯示右上角時間"}
              </ThemedText>
            </View>
          </View>
        ),
      },

      // 3. 性能模式選擇（即時生效）
      {
        key: "performance-mode",
        sectionId: "performance-mode",
        render: () => (
          <View style={{ marginBottom: spacing * 2 }}>
            <ThemedText style={{ color: "#fff", fontSize: 18, marginBottom: spacing }}>
              性能模式（即時生效）
            </ThemedText>
            <View style={{ flexDirection: "row", gap: spacing, flexWrap: "wrap" }}>
              {[
                { mode: AIMode.LowMemory, label: "省電模式", color: "#888" },
                { mode: AIMode.Balanced, label: "均衡模式", color: "#4CAF50" },
                { mode: AIMode.HighPerformance, label: "極致模式", color: "#00BCD4" },
              ].map(({ mode, label, color }) => (
                <StyledButton
                  key={mode}
                  text={label}
                  variant={aiMode === mode ? "primary" : "ghost"}
                  style={{
                    backgroundColor: aiMode === mode ? color : undefined,
                    minWidth: 120,
                  }}
                  onPress={() => setAIMode(mode)}
                />
              ))}
            </View>
            <ThemedText style={{ color: "#aaa", fontSize: 12, marginTop: spacing / 2 }}>
              {aiMode === AIMode.LowMemory && "適合低配設備，極省記憶體"}
              {aiMode === AIMode.Balanced && "推薦設定，流暢又省電"}
              {aiMode === AIMode.HighPerformance && "適合高階電視，極致絲滑"}
            </ThemedText>
          </View>
        ),
      },

      // 4. 其他原有項目
      deviceType !== "mobile"
        ? {
            key: "remote",
            sectionId: "remote",
            render: (onSectionFocus) => (
              <RemoteInputSection
                onChanged={markAsChanged}
                onFocus={onSectionFocus}
              />
            ),
          }
        : null,
      {
        key: "api",
        sectionId: "api",
        render: (onSectionFocus) => (
          <APIConfigSection
            ref={apiSectionRef}
            onChanged={markAsChanged}
            hideDescription={deviceType === "mobile"}
            onFocus={onSectionFocus}
          />
        ),
      },
      deviceType !== "mobile"
        ? {
            key: "livestream",
            sectionId: "livestream",
            render: (onSectionFocus) => (
              <LiveStreamSection
                ref={liveStreamSectionRef}
                onChanged={markAsChanged}
                onFocus={onSectionFocus}
              />
            ),
          }
        : null,
      Platform.OS === "android"
        ? {
            key: "update",
            sectionId: "update",
            render: () => <UpdateSection />,
          }
        : null,
    ];

    return list.filter((item): item is SectionItem => item !== null);
  }, [aiMode, deviceType, markAsChanged, setAIMode, showPlayerClock, spacing, togglePlayerClock]);

  // TV遥控器事件处理 - 仅在TV设备上启用
  const handleTVEvent = useCallback(
    (event: any) => {
      if (deviceType !== "tv") return;

      if (event.eventType === "down") {
        setCurrentFocusIndex((prev) => {
          const next = Math.min(prev + 1, sections.length);
          setCurrentSection(sections[next]?.sectionId ?? null);
          return next;
        });
      } else if (event.eventType === "up") {
        setCurrentFocusIndex((prev) => {
          const next = Math.max(prev - 1, 0);
          setCurrentSection(sections[next]?.sectionId ?? null);
          return next;
        });
      }
    },
    [deviceType, sections]
  );

  useTVEventHandler(deviceType === "tv" ? handleTVEvent : () => {});

  // 动态样式
  const dynamicStyles = useMemo(
    () => createResponsiveStyles(deviceType, spacing, insets),
    [deviceType, spacing, insets]
  );

  const renderSettingsContent = () => (
    <KeyboardAwareScrollView
      enableOnAndroid={true}
      extraScrollHeight={20}
      keyboardOpeningTime={0}
      keyboardShouldPersistTaps="always"
      scrollEnabled={true}
      style={{ flex: 1, backgroundColor }}
    >
      <ThemedView style={[commonStyles.container, dynamicStyles.container]}>
        {deviceType === "tv" && (
          <View style={dynamicStyles.header}>
            <ThemedText style={dynamicStyles.title}>设置</ThemedText>
          </View>
        )}

        <View style={dynamicStyles.scrollView}>
          {sections.map((item, index) => (
            <View key={item.key} style={dynamicStyles.itemWrapper}>
              {item.render(() => {
                setCurrentFocusIndex(index);
                setCurrentSection(item.sectionId);
              })}
            </View>
          ))}
        </View>

        <View style={dynamicStyles.footer}>
          <StyledButton
            text={isLoading ? "保存中..." : "保存设置"}
            onPress={() => {
              setCurrentFocusIndex(sections.length);
              setCurrentSection(null);
              handleSave();
            }}
            variant="primary"
            disabled={!hasChanges || isLoading}
            style={[
              dynamicStyles.saveButton,
              (!hasChanges || isLoading) && dynamicStyles.disabledButton,
            ]}
          />
        </View>
      </ThemedView>
    </KeyboardAwareScrollView>
  );

  // 根据设备类型决定是否包装在响应式导航中
  if (deviceType === "tv") {
    return renderSettingsContent();
  }

  return (
    <ResponsiveNavigation>
      <ResponsiveHeader title="设置" showBackButton />
      {renderSettingsContent()}
    </ResponsiveNavigation>
  );
}

const createResponsiveStyles = (deviceType: string, spacing: number, insets: any) => {
  const isMobile = deviceType === "mobile";
  const isTablet = deviceType === "tablet";
  const isTV = deviceType === "tv";
  const minTouchTarget = DeviceUtils.getMinTouchTargetSize();

  return StyleSheet.create({
    container: {
      flex: 1,
      padding: spacing,
      paddingTop: isTV ? spacing * 2 : isMobile ? insets.top + spacing : insets.top + spacing * 1.5,
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: spacing,
    },
    title: {
      fontSize: isMobile ? 24 : isTablet ? 28 : 32,
      fontWeight: "bold",
      paddingTop: spacing,
      color: "white",
    },
    scrollView: {
      flex: 1,
    },
    listContent: {
      paddingBottom: spacing,
    },
    footer: {
      paddingTop: spacing,
      alignItems: isMobile ? "center" : "flex-end",
    },
    saveButton: {
      minHeight: isMobile ? minTouchTarget : isTablet ? 50 : 50,
      width: isMobile ? "100%" : isTablet ? 140 : 120,
      maxWidth: isMobile ? 280 : undefined,
    },
    disabledButton: {
      opacity: 0.5,
    },
    itemWrapper: {
      marginBottom: spacing,
    },
  });
};
