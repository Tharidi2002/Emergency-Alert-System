import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  Pressable,
  ScrollView,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

interface LoginScreenProps {
  onLogin: (username: string, password: string) => void;
  onRegister: () => void;
  loading?: boolean;
  error?: string;
}

export default function LoginScreen({
  onLogin,
  onRegister,
  loading = false,
  error,
}: LoginScreenProps) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState('');

  const handleLogin = () => {
    setValidationError('');

    if (!username.trim() || !password) {
      setValidationError('Please enter your username and password.');
      return;
    }

    onLogin(username.trim(), password);
  };

  return (
    <KeyboardAvoidingView
      style={{
        flex: 1,
        backgroundColor: '#0c2742',
      }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          padding: 24,
          backgroundColor: '#0c2742',
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="mx-auto w-full max-w-md">
          {/* Branding */}
          <View className="mb-8 items-center">
            <View className="mb-5 h-32 w-32 items-center justify-center rounded-3xl bg-white p-3 shadow-lg">
              <Image
                source={require('../../../assets/images/logo.png')}
                style={{
                  width: 96,
                  height: 96,
                  resizeMode: 'contain',
                }}
              />
            </View>

            <Text className="text-3xl font-extrabold tracking-tight text-dmeas-orange">DMEAS</Text>

            <Text className="mt-2 text-center text-sm leading-6 text-slate-500">
              Disaster Management and Emergency Alert System
            </Text>
          </View>

          {/* Login Card */}
          <View className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
            {/* Card Heading */}
            <View className="mb-7">
              <Text className="text-2xl font-bold text-dmeas-navy">Welcome back</Text>

              <Text className="mt-2 text-sm text-slate-500">Sign in to access your account.</Text>
            </View>

            {/* Username */}
            <View className="mb-5">
              <Text className="mb-2 text-sm font-semibold text-dmeas-navy">Username or Email</Text>

              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="Enter your username or email"
                placeholderTextColor="#94a3b8"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                editable={!loading}
                className="h-14 rounded-xl border border-slate-200 bg-slate-50 px-4 text-base text-dmeas-navy"
              />
            </View>

            {/* Password */}
            <View className="mb-5">
              <Text className="mb-2 text-sm font-semibold text-dmeas-navy">Password</Text>

              <View className="h-14 flex-row items-center rounded-xl border border-slate-200 bg-slate-50 px-4">
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Enter your password"
                  placeholderTextColor="#94a3b8"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  editable={!loading}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                  className="flex-1 text-base text-dmeas-navy"
                />

                <Pressable
                  onPress={() => setShowPassword(!showPassword)}
                  disabled={loading}
                  className="ml-3"
                >
                  <Text className="text-sm font-semibold text-dmeas-cyan">
                    {showPassword ? 'Hide' : 'Show'}
                  </Text>
                </Pressable>
              </View>
            </View>

            {/* Error Message */}
            {!!(validationError || error) && (
              <View className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3">
                <Text className="text-sm text-red-700">{validationError || error}</Text>
              </View>
            )}

            {/* Login Button */}
            <Pressable
              onPress={handleLogin}
              disabled={loading}
              className={`mt-3 h-14 flex-row items-center justify-center rounded-xl ${
                loading ? 'bg-orange-300' : 'bg-dmeas-orange'
              }`}
            >
              <Text className="text-base font-bold text-white">
                {loading ? 'Signing In...' : 'Sign In'}
              </Text>
            </Pressable>

            {/* Registration Navigation */}
            <View className="mt-6 flex-row flex-wrap items-center justify-center">
              <Text className="text-sm text-slate-500">Don&apos;t have an account? </Text>

              <Pressable onPress={onRegister} disabled={loading}>
                <Text className="text-sm font-bold text-dmeas-orange">Register as a Customer</Text>
              </Pressable>
            </View>
          </View>

          {/* Footer */}
          <Text className="mt-8 text-center text-xs leading-5 text-slate-400">
            Emergency response through connected communities.
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
