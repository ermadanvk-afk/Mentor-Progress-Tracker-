import { Tabs } from 'expo-router';
import { CalendarDays, CheckSquare, LogOut, Megaphone, Moon, Sun, User as UserIcon } from 'lucide-react-native';
import { Text, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../../src/context/AuthContext';
import { useTheme } from '../../src/context/ThemeContext';

export default function PolestarLayout() {
  const { logout } = useAuth();
  const { colors, isDark, toggleTheme } = useTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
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
              backgroundColor: colors.primaryLight,
            }}
          >
            <Text style={{ color: colors.primary, fontSize: 11, fontWeight: '800' }}>
              MENTOR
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
          title: 'Log & Targets',
          tabBarIcon: ({ color, size }) => <CheckSquare color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="progress"
        options={{
          title: 'Monthly Progress',
          tabBarIcon: ({ color, size }) => <CalendarDays color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="broadcasts"
        options={{
          title: 'Broadcasts',
          tabBarIcon: ({ color, size }) => <Megaphone color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'My Profile',
          tabBarIcon: ({ color, size }) => <UserIcon color={color} size={size} />,
        }}
      />
    </Tabs>
  );
}
