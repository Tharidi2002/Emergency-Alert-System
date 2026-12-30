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
  ActivityIndicator,
} from 'react-native';

export interface RegisterCustomerData {
  firstName: string;
  middleName: string;
  lastName: string;
  username: string;
  password: string;
}

interface RegisterCustomerScreenProps {
  onRegister: (data: RegisterCustomerData) => void | Promise<void>;
  onBackToLogin: () => void;
  loading?: boolean;
  error?: string;
}

export default function RegisterCustomerScreen({
  onRegister,
  onBackToLogin,
  loading = false,
  error = '',
}: RegisterCustomerScreenProps): React.JSX.Element {
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState('');

  const inputStyle = {
    height: 48,
    borderWidth: 1,
    borderColor: '#dce3e9',
    borderRadius: 10,
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#0c2742',
    backgroundColor: '#f8fafc',
  } as const;

  const handleRegister = () => {
    setValidationError('');

    if (
      !firstName.trim() ||
      !lastName.trim() ||
      !username.trim() ||
      !password ||
      !confirmPassword
    ) {
      setValidationError('Please complete all required fields.');
      return;
    }

    if (password.length < 8) {
      setValidationError('Password must contain at least 8 characters.');
      return;
    }

    if (password !== confirmPassword) {
      setValidationError('Passwords do not match.');
      return;
    }

    onRegister({
      firstName: firstName.trim(),
      middleName: middleName.trim(),
      lastName: lastName.trim(),
      username: username.trim(),
      password,
    });
  };

  const renderLabel = (label: string, optional = false) => (
    <Text className="mb-2 text-sm font-semibold text-dmeas-navy">
      {label}
      {optional && <Text className="font-normal text-slate-400"> (Optional)</Text>}
    </Text>
  );

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: '#0c2742' }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          flexGrow: 1,
          justifyContent: 'center',
          alignItems: 'center',
          paddingVertical: 32,
          paddingHorizontal: 20,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Logo */}
        <View className="mb-5 items-center">
          <View
            style={{
              width: 90,
              height: 90,
              backgroundColor: '#ffffff',
              borderRadius: 22,
              alignItems: 'center',
              justifyContent: 'center',
              padding: 8,
              borderWidth: 1,
              borderColor: '#edf0f3',
            }}
          >
            <Image
              source={require('../../../assets/images/logo.png')}
              style={{
                width: 74,
                height: 74,
                resizeMode: 'contain',
              }}
            />
          </View>
        </View>

        {/* Heading */}
        <View className="mb-6 items-center">
          <Text
            style={{
              color: '#fd6f03',
              fontSize: 26,
              fontWeight: '800',
              marginBottom: 6,
            }}
          >
            Create Account
          </Text>

          <Text className="text-center text-sm text-slate-500">
            Register to access the DMEAS platform
          </Text>
        </View>

        {/* Registration Card */}
        <View
          style={{
            width: '100%',
            maxWidth: 440,
            alignSelf: 'center',
            backgroundColor: '#ffffff',
            borderRadius: 22,
            padding: 26,
          }}
        >
          {/* First Name */}
          <View className="mb-4">
            {renderLabel('First Name')}

            <TextInput
              value={firstName}
              onChangeText={setFirstName}
              placeholder="Enter your first name"
              placeholderTextColor="#94a3b8"
              style={inputStyle}
              autoCapitalize="words"
              autoCorrect={false}
              editable={!loading}
            />
          </View>

          {/* Middle Name */}
          <View className="mb-4">
            {renderLabel('Middle Name', true)}

            <TextInput
              value={middleName}
              onChangeText={setMiddleName}
              placeholder="Enter your middle name"
              placeholderTextColor="#94a3b8"
              style={inputStyle}
              autoCapitalize="words"
              autoCorrect={false}
              editable={!loading}
            />
          </View>

          {/* Last Name */}
          <View className="mb-4">
            {renderLabel('Last Name')}

            <TextInput
              value={lastName}
              onChangeText={setLastName}
              placeholder="Enter your last name"
              placeholderTextColor="#94a3b8"
              style={inputStyle}
              autoCapitalize="words"
              autoCorrect={false}
              editable={!loading}
            />
          </View>

          {/* Username */}
          <View className="mb-4">
            {renderLabel('Username')}

            <TextInput
              value={username}
              onChangeText={setUsername}
              placeholder="Choose a username"
              placeholderTextColor="#94a3b8"
              style={inputStyle}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
            />
          </View>

          {/* Password */}
          <View className="mb-4">
            {renderLabel('Password')}

            <View className="relative justify-center">
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Create a password"
                placeholderTextColor="#94a3b8"
                style={{ ...inputStyle, paddingRight: 75 }}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!loading}
              />

              <Pressable
                onPress={() => setShowPassword(!showPassword)}
                disabled={loading}
                style={{
                  position: 'absolute',
                  right: 14,
                  paddingVertical: 8,
                }}
              >
                <Text className="text-xs font-semibold text-dmeas-cyan">
                  {showPassword ? 'HIDE' : 'SHOW'}
                </Text>
              </Pressable>
            </View>
          </View>

          {/* Confirm Password */}
          <View className="mb-5">
            {renderLabel('Confirm Password')}

            <TextInput
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              placeholder="Re-enter your password"
              placeholderTextColor="#94a3b8"
              style={inputStyle}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
              editable={!loading}
              returnKeyType="done"
              onSubmitEditing={handleRegister}
            />
          </View>

          {/* Error Message */}
          {!!(validationError || error) && (
            <View
              style={{
                backgroundColor: '#fff1f0',
                borderRadius: 8,
                padding: 12,
                marginBottom: 16,
              }}
            >
              <Text className="text-sm text-red-600">{validationError || error}</Text>
            </View>
          )}

          {/* Create Account Button */}
          <Pressable
            onPress={handleRegister}
            disabled={loading}
            style={{
              height: 50,
              backgroundColor: loading ? '#fca66d' : '#fd6f03',
              borderRadius: 10,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 20,
            }}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text className="text-base font-bold text-white">Create Account</Text>
            )}
          </Pressable>

          {/* Login Navigation */}
          <View className="flex-row justify-center items-center">
            <Text className="text-sm text-slate-500">Already have an account? </Text>

            <Pressable onPress={onBackToLogin} disabled={loading}>
              <Text className="text-sm font-bold text-dmeas-orange">Sign In</Text>
            </Pressable>
          </View>
        </View>

        {/* Footer */}
        <Text className="mt-6 text-xs text-slate-400">
          Disaster Management & Emergency Alert System
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
