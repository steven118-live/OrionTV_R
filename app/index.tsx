// app/index.tsx （僅改 index.tsx：保留 Auto-Hide / AI Mode，收斂初始化與渲染守衛）
import React, { useEffect, useCallback, useRef, useState, useMemo } from "react";
import {
  View,
  StyleSheet,
  ActivityIndicator,
  FlatList,
  Pressable,
  Animated,
  StatusBar,
  Platform,
  BackHandler,
  ToastAndroid,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ThemedView } from "@/components/ThemedView";
import { ThemedText } from "@/components/ThemedText";
import { api } from "@/services/api";
import VideoCard from "@/components/VideoCard";
import { useFocusEffect, useRouter } from "expo-router";
import { Search, Settings, LogOut, Heart } from "lucide-react-native";
import { StyledButton } from "@/components/StyledButton";
import useHomeStore, { RowItem, Category } from "@/stores/homeStore";
import useAuthStore from "@/stores/authStore";
import { useUpdateStore } from "@/stores/updateStore";
import { checkForUpdateOnceAfterInit } from "@/hooks/useHomeUpdateCheck";
import CustomScrollView from "@/components/CustomScrollView";
import { useResponsiveLayout } from "@/hooks/useResponsiveLayout";
import { getCommonResponsiveStyles } from "@/utils/ResponsiveStyles";
import ResponsiveNavigation from "@/components/navigation/ResponsiveNavigation";
import { useApiConfig, getApiConfigErrorMessage } from "@/hooks/useApiConfig";
import { Colors } from "@/constants/Colors";
import { useUIStore, AIMode } from "@/stores/uiStore";  // 改成這行！

export default function HomeScreen() {
  const router = useRouter();
  const colorScheme = "dark";
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const fadeHeaderAnim = useRef(new Animated.Value(1)).current;
  const headerTargetRef = useRef<number>(1);
  const headerTranslateY = fadeHeaderAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [-100, 0],
  });
  const insets = useSafeAreaInsets();
  const responsiveConfig = useResponsiveLayout();
  const commonStyles = getCommonResponsiveStyles(responsiveConfig);
  const { deviceType, spacing, columns, cardWidth } = responsiveConfig;

  const {
    categories,
    selectedCategory,
    contentData,
    loading,
    loadingMore,
    error,
    fetchInitialData,
    loadMoreData,
    selectCategory,
    refreshPlayRecords,
    clearError,
  } = useHomeStore();
  const { isLoggedIn, logout } = useAuthStore();
  const updateAvailable = useUpdateStore((state) => state.updateAvailable);
  const apiConfigStatus = useApiConfig();
  const flatListRef = useRef<FlatList>(null);
  const hasInitialized = useRef(false);
  const prevRowRef = useRef(0);
  const [initReady, setInitReady] = useState(false);
  const [hideUI, setHideUI] = useState(false);
  const isTV = deviceType === "tv";
  const isTablet = deviceType === "tablet";
  const isMobile = deviceType === "mobile";
  const hasShownInvalidToast = useRef(false);
  const backPressTimeRef = useRef<number | null>(null);
  const firstCategoryButtonRef = useRef<any>(null);
  const { width, height } = useWindowDimensions();
  const isLandscape = width > height;
  const orientationKey = isLandscape ? "landscape" : "portrait";
  const enableHeaderAutoHide = useUIStore((state) => state.enableHeaderAutoHide);
  const headerPadding =
    enableHeaderAutoHide && hideUI
      ? isTV
        ? Math.max(120, height * 0.18)
        : Math.max(100, height * 0.15)
      : 0;
  const aiMode: AIMode = useUIStore((state) => state.aiMode);

  const getVisibleRows = useCallback(() => {
    let baseRows = isTV ? 1.5 : 2.5;
    if (hideUI) baseRows += 0.5;
    switch (aiMode) {
      case "low":
        return baseRows;
      case "balanced":
        return baseRows * 1.5;
      case "high":
        return baseRows * 2;
      default:
        return baseRows * 1.5;
    }
  }, [isTV, hideUI, aiMode]);

  const visibleRows = getVisibleRows() ?? (isTV ? 4 : 6);
  const itemsPerRow = isTV ? 5 : columns;
  const itemHeight = cardWidth + spacing;
  const visibleHeight = itemHeight * visibleRows;
  const LOAD_MORE_THRESHOLD = Math.max(visibleHeight * 1.5, 300);
  const onEndReachedThreshold = Math.min(LOAD_MORE_THRESHOLD / Math.max(visibleHeight, 1), 0.9);

  // 完全動態性能參數（根據 AI_MODE + 可見區域自動調整）
  const performanceParams = useMemo(() => {
    const cardsInFirstScreen = Math.ceil(visibleRows * itemsPerRow * 1.5);

    const config = {
      low: {
        initial: Math.floor(cardsInFirstScreen * 0.6),
        batch: Math.max(4, itemsPerRow),
        window: 7,
      },
      balanced: {
        initial: cardsInFirstScreen,
        batch: itemsPerRow * 3,
        window: Math.max(11, Math.ceil(visibleRows * 4) + 1),
      },
      high: {
        initial: cardsInFirstScreen * 3,
        batch: itemsPerRow * 8,
        window: 31,
      },
    };

    return config[aiMode];
  }, [visibleRows, itemsPerRow, aiMode]);

  const getContentGap = useCallback(() => {
    if (!isTV) return spacing;
    const CARD_WIDTH = width / 5;
    const totalColumns = 5;
    const leftover = width - CARD_WIDTH * totalColumns;
    return leftover / (totalColumns + 1);
  }, [isTV, spacing, width]);

  // 僅依賴既有 apiConfigStatus 狀態守衛做首頁初始化，不另外發起第二輪 API 檢查
  useEffect(() => {
    let cancelled = false;

    if (apiConfigStatus.needsConfiguration) return;
    if (apiConfigStatus.isValidating) return;

    if (apiConfigStatus.isValid === false) {
      if (!hasShownInvalidToast.current) {
        ToastAndroid.show("目前检查API服务器中..请稍待", ToastAndroid.LONG);
        hasShownInvalidToast.current = true;
      }
      return;
    }

    if (apiConfigStatus.isValid !== true) return;
    hasShownInvalidToast.current = false;

    if (hasInitialized.current) return;

    const initialize = async () => {
      try {
        await refreshPlayRecords();
        if (cancelled) return;

        if (isLoggedIn) {
          useHomeStore.getState().initEpisodeSelection();
          await new Promise((resolve) => setTimeout(resolve, 350));
          if (cancelled) return;

          useHomeStore.getState().initEpisodeSelection();
          hasInitialized.current = true;
          setInitReady(true);
          void checkForUpdateOnceAfterInit();
        }
      } catch (err) {
        console.error("Home 初始化失败", err);
        hasInitialized.current = false;
      }
    };

    initialize();

    return () => {
      cancelled = true;
    };
  }, [
    apiConfigStatus.needsConfiguration,
    apiConfigStatus.isValid,
    apiConfigStatus.isValidating,
    isLoggedIn,
    refreshPlayRecords,
  ]);

  useFocusEffect(
    useCallback(() => {
      refreshPlayRecords();
    }, [refreshPlayRecords])
  );

  useFocusEffect(
    useCallback(() => {
      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      let subscription: any = null;

      const handleBackPress = () => {
        if (!initReady) return true;

        flatListRef.current?.scrollToOffset({ offset: 0, animated: true });
        if (hideUI) setHideUI(false);

        if (isTV || isTablet) {
          Animated.timing(fadeHeaderAnim, {
            toValue: 1,
            duration: 300,
            useNativeDriver: true,
          }).start(() => {
            if (timeoutId) clearTimeout(timeoutId);
            timeoutId = setTimeout(() => {
              firstCategoryButtonRef.current?.focus?.();
            }, 100);
          });
        }

        const now = Date.now();
        if (!backPressTimeRef.current || now - backPressTimeRef.current > 2000) {
          backPressTimeRef.current = now;
          ToastAndroid.show("再按一次返回键退出应用", ToastAndroid.SHORT);
          return true;
        }
        BackHandler.exitApp();
        return true;
      };

      if (Platform.OS === "android") {
        subscription = BackHandler.addEventListener("hardwareBackPress", handleBackPress);
      }

      return () => {
        if (timeoutId) clearTimeout(timeoutId);
        if (subscription) subscription.remove();
        backPressTimeRef.current = null;
      };
    }, [initReady, hideUI, isTV, isTablet, fadeHeaderAnim])
  );

  useEffect(() => {
    if (!selectedCategory) return;
    if (selectedCategory.tags && !selectedCategory.tag) {
      const defaultTag = selectedCategory.tags[0];
      setSelectedTag(defaultTag);
      selectCategory({ ...selectedCategory, tag: defaultTag });
      return;
    }
    if (
      apiConfigStatus.isConfigured &&
      !apiConfigStatus.needsConfiguration &&
      !apiConfigStatus.isValidating
    ) {
      if (selectedCategory.tags && selectedCategory.tag) {
        fetchInitialData();
      } else if (!selectedCategory.tags) {
        fetchInitialData();
      }
    }
  }, [
    selectedCategory,
    selectedCategory?.tag,
    apiConfigStatus.isConfigured,
    apiConfigStatus.needsConfiguration,
    apiConfigStatus.isValidating,
    fetchInitialData,
    selectCategory,
  ]);

  useEffect(() => {
    if (apiConfigStatus.needsConfiguration && error) clearError();
  }, [apiConfigStatus.needsConfiguration, error, clearError]);

  // ---- UI 顯示/隱藏控制（Auto-Hide） ----
  const handleFocusRow = useCallback(
    (rowIndex: number) => {
      if (!isTV && !isTablet) return;
      if (!initReady) return;
      if (!enableHeaderAutoHide) return;

      const prevRow = prevRowRef.current;
      if (rowIndex > prevRow && rowIndex > 0) {
        if (!hideUI) {
          setHideUI(true);
          headerTargetRef.current = 0;
          Animated.timing(fadeHeaderAnim, {
            toValue: 0,
            duration: 300,
            useNativeDriver: true,
          }).start();
        }
      } else if (rowIndex === 0 && hideUI) {
        setHideUI(false);
        headerTargetRef.current = 1;
        Animated.timing(fadeHeaderAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }).start(() => {
          flatListRef.current?.scrollToOffset({ offset: 0, animated: false });
        });
      }
      prevRowRef.current = rowIndex;
    },
    [isTV, isTablet, initReady, enableHeaderAutoHide, hideUI, fadeHeaderAnim]
  );

  useEffect(() => {
    if (!enableHeaderAutoHide) {
      headerTargetRef.current = 1;
      fadeHeaderAnim.setValue(1);
      setHideUI(false);
      return;
    }
    const targetValue = hideUI ? 0 : 1;
    if (headerTargetRef.current !== targetValue) {
      headerTargetRef.current = targetValue;
      Animated.timing(fadeHeaderAnim, {
        toValue: targetValue,
        duration: 300,
        useNativeDriver: true,
      }).start();
    }
  }, [hideUI, enableHeaderAutoHide, fadeHeaderAnim]);

  useEffect(() => {
    if (!loading && contentData.length > 0) {
      Animated.timing(fadeAnim, { toValue: 1, duration: 300, useNativeDriver: true }).start();
    } else if (loading) {
      fadeAnim.setValue(0);
    }
  }, [loading, contentData.length, fadeAnim]);

  const handleCategorySelect = useCallback(
    (category: Category) => {
      setSelectedTag(null);
      selectCategory(category);
    },
    [selectCategory]
  );

  const handleTagSelect = useCallback(
    (tag: string) => {
      setSelectedTag(tag);
      if (selectedCategory) selectCategory({ ...selectedCategory, tag });
    },
    [selectedCategory, selectCategory]
  );

  const handleSettingsPress = useCallback(() => {
    router.push("/settings");
  }, [router]);

  const dynamicStyles = useMemo(
    () =>
      StyleSheet.create({
        container: {
          flex: 1,
          paddingTop:
            deviceType === "mobile"
              ? insets.top
              : deviceType === "tablet"
                ? insets.top + 20
                : 40,
        },
        headerContainer: {
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
          paddingHorizontal: spacing * 1.5,
          marginBottom: spacing,
        },
        headerTitle: {
          fontSize: deviceType === "mobile" ? 24 : deviceType === "tablet" ? 28 : 32,
          fontWeight: "bold",
          paddingTop: 16,
        },
        rightHeaderButtons: {
          flexDirection: "row",
          alignItems: "center",
        },
        iconButton: {
          borderRadius: 30,
          marginLeft: spacing / 2,
        },
        updateIconWrap: {
          position: "relative",
        },
        redDot: {
          position: "absolute",
          top: -2,
          right: -3,
          width: 8,
          height: 8,
          borderRadius: 4,
          backgroundColor: "#EF4444",
        },
        categoryContainer: {
          paddingBottom: spacing / 2,
        },
        categoryListContent: {
          paddingHorizontal: spacing,
        },
        categoryButton: {
          paddingHorizontal: isTV ? spacing / 4 : spacing / 2,
          paddingVertical: spacing / 2,
          borderRadius: deviceType === "mobile" ? 6 : 8,
          marginHorizontal: isTV ? spacing / 4 : spacing / 2,
        },
        categoryText: {
          fontSize: deviceType === "mobile" ? 14 : 16,
          fontWeight: "500",
        },
        contentContainer: {
          flex: 1,
        },
      }),
    [deviceType, insets.top, spacing, isTV]
  );

  const renderCategory = useCallback(
    ({ item, index }: { item: Category; index: number }) => {
      const isSelected = selectedCategory?.title === item.title;
      return (
        <StyledButton
          ref={index === 0 ? firstCategoryButtonRef : null}
          hasTVPreferredFocus={index === 0}
          text={item.title}
          onPress={() => handleCategorySelect(item)}
          isSelected={isSelected}
          style={dynamicStyles.categoryButton}
          textStyle={dynamicStyles.categoryText}
        />
      );
    },
    [
      selectedCategory?.title,
      handleCategorySelect,
      dynamicStyles.categoryButton,
      dynamicStyles.categoryText,
    ]
  );

  const renderContentItem = useCallback(
    ({ item, index }: { item: RowItem; index: number }) => {
      const rowIndex = Math.floor(index / itemsPerRow);
      return (
        <View style={{ flex: 1 / itemsPerRow, padding: spacing / 2 }}>
          <VideoCard
            {...item}
            api={api}
            onRecordDeleted={fetchInitialData}
            onFocus={
              !isMobile && enableHeaderAutoHide ? () => handleFocusRow(rowIndex) : undefined
            }
          />
        </View>
      );
    },
    [itemsPerRow, spacing, fetchInitialData, isMobile, enableHeaderAutoHide, handleFocusRow]
  );

  const renderFooter = useCallback(() => {
    if (!loadingMore) return null;
    return (
      <View style={{ paddingVertical: spacing * 2, alignItems: "center" }}>
        <ActivityIndicator size="large" />
      </View>
    );
  }, [loadingMore, spacing]);

  const shouldShowApiConfig =
    apiConfigStatus.needsConfiguration && selectedCategory && !selectedCategory.tags;

  const headerAndCategoryElement = useMemo(
    () => (
      <Animated.View
        style={{
          opacity: enableHeaderAutoHide ? fadeHeaderAnim : 1,
          transform: [{ translateY: enableHeaderAutoHide ? headerTranslateY : 0 }],
        }}
      >
        {deviceType === "mobile" && <StatusBar barStyle="light-content" />}
        {(enableHeaderAutoHide ? !hideUI : true) && deviceType !== "mobile" && (
          <View style={dynamicStyles.headerContainer}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <ThemedText style={dynamicStyles.headerTitle}>首页</ThemedText>
              <Pressable
                android_ripple={
                  Platform.isTV || deviceType !== "tv"
                    ? { color: "transparent" }
                    : { color: Colors.dark.link }
                }
                style={{ marginLeft: 20 }}
                onPress={() => router.push("/live")}
              >
                {({ focused }) => (
                  <ThemedText
                    style={[dynamicStyles.headerTitle, { color: focused ? "white" : "grey" }]}
                  >
                    直播
                  </ThemedText>
                )}
              </Pressable>
            </View>
            <View style={dynamicStyles.rightHeaderButtons}>
              <StyledButton
                style={dynamicStyles.iconButton}
                onPress={() => router.push("/favorites")}
                variant="ghost"
              >
                <Heart color={colorScheme === "dark" ? "white" : "black"} size={24} />
              </StyledButton>
              <StyledButton
                style={dynamicStyles.iconButton}
                onPress={() => router.push({ pathname: "/search" })}
                variant="ghost"
              >
                <Search color={colorScheme === "dark" ? "white" : "black"} size={24} />
              </StyledButton>
              <StyledButton
                style={dynamicStyles.iconButton}
                onPress={handleSettingsPress}
                variant="ghost"
              >
                <View style={dynamicStyles.updateIconWrap}>
                  <Settings color={colorScheme === "dark" ? "white" : "black"} size={24} />
                  {updateAvailable && <View style={dynamicStyles.redDot} />}
                </View>
              </StyledButton>
              {isLoggedIn && (
                <StyledButton
                  style={dynamicStyles.iconButton}
                  onPress={logout}
                  variant="ghost"
                >
                  <LogOut color={colorScheme === "dark" ? "white" : "black"} size={24} />
                </StyledButton>
              )}
            </View>
          </View>
        )}
        {(enableHeaderAutoHide ? !hideUI : true) && (
          <View style={dynamicStyles.categoryContainer}>
            <FlatList
              data={categories}
              renderItem={renderCategory}
              keyExtractor={(item) => item.title}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={dynamicStyles.categoryListContent}
            />
          </View>
        )}
        {(enableHeaderAutoHide ? !hideUI : true) && selectedCategory?.tags && (
          <View style={dynamicStyles.categoryContainer}>
            <FlatList
              data={selectedCategory.tags}
              renderItem={({ item, index }) => (
                <StyledButton
                  hasTVPreferredFocus={index === 0}
                  text={item}
                  onPress={() => handleTagSelect(item)}
                  isSelected={selectedTag === item}
                  style={dynamicStyles.categoryButton}
                  textStyle={dynamicStyles.categoryText}
                  variant="ghost"
                />
              )}
              keyExtractor={(item) => item}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={dynamicStyles.categoryListContent}
            />
          </View>
        )}
      </Animated.View>
    ),
    [
      enableHeaderAutoHide,
      fadeHeaderAnim,
      headerTranslateY,
      deviceType,
      hideUI,
      dynamicStyles,
      router,
      colorScheme,
      handleSettingsPress,
      updateAvailable,
      isLoggedIn,
      logout,
      categories,
      renderCategory,
      selectedCategory,
      handleTagSelect,
      selectedTag,
    ]
  );

  const content = (
    <ThemedView style={[commonStyles.container, dynamicStyles.container]}>
      {headerAndCategoryElement}
      {shouldShowApiConfig ? (
        <View style={commonStyles.center}>
          <ThemedText type="subtitle" style={{ padding: spacing, textAlign: "center" }}>
            {getApiConfigErrorMessage(apiConfigStatus)}
          </ThemedText>
        </View>
      ) : apiConfigStatus.isValidating ? (
        <View style={commonStyles.center}>
          <ActivityIndicator size="large" />
          <ThemedText type="subtitle" style={{ padding: spacing, textAlign: "center" }}>
            正在验证服务器配置...
          </ThemedText>
        </View>
      ) : apiConfigStatus.error && !apiConfigStatus.isValid ? (
        <View style={commonStyles.center}>
          <ThemedText type="subtitle" style={{ padding: spacing, textAlign: "center" }}>
            {apiConfigStatus.error}
          </ThemedText>
        </View>
      ) : loading ? (
        <View style={commonStyles.center}>
          <ActivityIndicator size="large" />
        </View>
      ) : error ? (
        <View style={commonStyles.center}>
          <ThemedText type="subtitle" style={{ padding: spacing }}>
            {error}
          </ThemedText>
        </View>
      ) : (
        <Animated.View style={[dynamicStyles.contentContainer, { opacity: fadeAnim }]}>
          {isTV ? (
            <FlatList
              ref={flatListRef}
              data={contentData}
              renderItem={renderContentItem}
              keyExtractor={(item, index) => item.id?.toString() ?? `item-${index}`}
              numColumns={itemsPerRow}
              columnWrapperStyle={{ gap: getContentGap(), paddingHorizontal: getContentGap() }}
              contentContainerStyle={{ paddingBottom: spacing * 4, paddingTop: headerPadding }}
              onEndReached={loadMoreData}
              onEndReachedThreshold={onEndReachedThreshold}
              ListFooterComponent={renderFooter}
              initialNumToRender={performanceParams.initial}
              maxToRenderPerBatch={performanceParams.batch}
              windowSize={performanceParams.window}
              removeClippedSubviews={true}
              key={`tv-flatlist-${orientationKey}`}
            />
          ) : (
            <CustomScrollView
              data={contentData}
              renderItem={renderContentItem}
              numColumns={itemsPerRow}
              loading={loading}
              loadingMore={loadingMore}
              error={error}
              onEndReached={loadMoreData}
              loadMoreThreshold={LOAD_MORE_THRESHOLD}
              emptyMessage={selectedCategory?.tags ? "请选择一个子分类" : "该分类下暂无内容"}
              ListFooterComponent={renderFooter}
            />
          )}
        </Animated.View>
      )}
    </ThemedView>
  );

  if (isTV) return content;
  return <ResponsiveNavigation>{content}</ResponsiveNavigation>;
}