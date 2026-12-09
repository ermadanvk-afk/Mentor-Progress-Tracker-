import { Tabs } from 'expo-router';
import { AlertTriangle, ClipboardList, LogOut, Moon, Settings as SettingsIcon, Sun, Users } from 'lucide-react-native';
import { Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';

export default function AdminLayout() {
  const { logout } = useAuth();
  const { colors, isDark, toggleTheme } = useTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.adminAccent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
        },
        headerStyle: { backgroundColor: colors.card },
        headerTitleStyle: { color: colors.text, fontWeight: '700', fontSize: 15 },
        headerTitle: 'Polestar Session 2026-27',
        headerLeft: () => (
          <View
            style={{
              marginLeft: 12,
              paddingHorizontal: 8,
              paddingVertical: 3,
              borderRadius: 6,
              backgroundColor: colors.adminAccentBg,
            }}
          >
            <Text style={{ color: colors.adminAccent, fontSize: 11, fontWeight: '800' }}>
              ADMIN
            </Text>
          </View>
        ),
        headerRight: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, marginRight: 14 }}>
            <TouchableOpacity onPress={toggleTheme} accessibilityLabel="Toggle dark mode">
              {isDark ? <Sun color={colors.warning} size={18} /> : <Moon color={colors.muted} size={18} />}
            </TouchableOpacity>
            <TouchableOpacity onPress={logout} accessibilityLabel="Sign out">
              <LogOut color={colors.danger} size={18} />
            </TouchableOpacity>
          </View>
        ),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Alerts & Progress',
          tabBarIcon: ({ color, size }) => <AlertTriangle color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="tickets"
        options={{
          title: 'Tickets & Queries',
          tabBarIcon: ({ color, size }) => <ClipboardList color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="manage"
        options={{
          title: 'Polestars & Access',
          tabBarIcon: ({ color, size }) => <Users color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: 'Admin Settings',
          tabBarIcon: ({ color, size }) => <SettingsIcon color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
