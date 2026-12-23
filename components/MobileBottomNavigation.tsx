import React from 'react';
import { View, StyleSheet, TouchableOpacity } from 'react-native';
import { useRouter, usePathname } from 'expo-router';
import { Home, Heart, Search, Settings, Tv } from 'lucide-react-native';
import { ThemedText } from '@/components/ThemedText';
import { useResponsiveLayout } from '@/hooks/useResponsiveLayout';
import { DeviceUtils } from '@/utils/DeviceUtils';
import { useUpdateStore } from '@/stores/updateStore';

interface NavigationItem {
  name: string;
  label: string;
  icon: any;
  route: string;
}

const navigationItems: NavigationItem[] = [
  {
    name: 'home',
    label: '首页',
    icon: Home,
    route: '/',
  },
  {
    name: 'live',
    label: '直播',
    icon: Tv,
    route: '/live',
  },
  {
    name: 'search',
    label: '搜索',
    icon: Search,
    route: '/search',
  },
  {
    name: 'favorites',
    label: '收藏',
    icon: Heart,
    route: '/favorites',
  },
  {
    name: 'settings',
    label: '设置',
    icon: Settings,
    route: '/settings',
  },
];

interface MobileBottomNavigationProps {
  colorScheme?: 'light' | 'dark';
}

export const MobileBottomNavigation: React.FC<MobileBottomNavigationProps> = ({
  colorScheme = 'dark',
}) => {
  const router = useRouter();
  const pathname = usePathname();
  const responsiveConfig = useResponsiveLayout();

  // 訂閱 updateStore，只在有新版時於設定圖示右上角顯示小紅點
  // （欄位名稱依 updateStore 實際定義相容 updateAvailable / hasUpdate）
  const hasNewVersion = useUpdateStore((state: any) =>
    Boolean(state.updateAvailable ?? state.hasUpdate)
  );

  // Only show on mobile devices
  if (responsiveConfig.deviceType !== 'mobile') {
    return null;
  }

  // 在手机端过滤掉直播 tab
  const filteredNavigationItems = navigationItems.filter(item =>
    responsiveConfig.deviceType !== 'mobile' || item.name !== 'live'
  );

  const handleNavigation = (route: string) => {
    if (route === '/') {
      router.push('/');
    } else {
      router.push(route as any);
    }
  };

  const isActiveRoute = (route: string) => {
    if (route === '/') {
      return pathname === '/';
    }
    return pathname.startsWith(route);
  };

  const activeColor = colorScheme === 'dark' ? '#007AFF' : '#007AFF';
  const inactiveColor = colorScheme === 'dark' ? '#8E8E93' : '#8E8E93';
  const backgroundColor = colorScheme === 'dark' ? '#1C1C1E' : '#F2F2F7';

  const dynamicStyles = StyleSheet.create({
    container: {
      backgroundColor,
      borderTopColor: colorScheme === 'dark' ? '#38383A' : '#C6C6C8',
    },
  });

  return (
    <View style={[styles.container, dynamicStyles.container]}>
      {filteredNavigationItems.map((item) => {
        const isActive = isActiveRoute(item.route);
        const IconComponent = item.icon;
        const showUpdateDot = item.name === 'settings' && hasNewVersion;

        return (
          <TouchableOpacity
            key={item.name}
            style={styles.tabItem}
            onPress={() => handleNavigation(item.route)}
            activeOpacity={0.7}
          >
            <View style={styles.iconWrapper}>
              <IconComponent
                size={24}
                color={isActive ? activeColor : inactiveColor}
              />
              {showUpdateDot && (
                <View
                  style={[
                    styles.updateDot,
                    { borderColor: backgroundColor },
                  ]}
                />
              )}
            </View>
            <ThemedText
              style={[
                styles.tabLabel,
                { color: isActive ? activeColor : inactiveColor },
              ]}
            >
              {item.label}
            </ThemedText>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    height: 84, // 49 + 35 for safe area
    paddingBottom: 35, // Safe area padding
    paddingTop: 8,
    paddingHorizontal: 8,
    borderTopWidth: 0.5,
    justifyContent: 'space-around',
    alignItems: 'flex-start',
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
    minHeight: DeviceUtils.getMinTouchTargetSize(),
  },
  iconWrapper: {
    position: 'relative',
    width: 24,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  updateDot: {
    position: 'absolute',
    top: -2,
    right: -3,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF3B30',
    borderWidth: 1,
    zIndex: 10,
  },
  tabLabel: {
    fontSize: 11,
    marginTop: 2,
    textAlign: 'center',
    fontWeight: '500',
  },
});

export default MobileBottomNavigation;