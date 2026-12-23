import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import axios from 'axios';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuthStore } from '../../store/authStore';

const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export default function EmailVerificationScreen() {
  const { user, userToken, signOut } = useAuthStore();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [isWorking, setIsWorking] = useState(false);

  const requestNewEmail = async () => {
    if (!userToken) return;
    setMessage('');
    setError('');
    setIsWorking(true);
    try {
      const response = await axios.post(
        `${API_BASE_URL}/auth/resend-verification`,
        {},
        { headers: { Authorization: `Bearer ${userToken}` } },
      );
      setMessage(
        response.data.data.sent
          ? 'A fresh verification link is on its way. Check your inbox and spam folder.'
          : 'We could not send the email. Please contact support for help.',
      );
    } catch {
      setError('Could not send the verification email. Please try again.');
    } finally {
      setIsWorking(false);
    }
  };

  const checkVerification = async () => {
    if (!userToken) return;
    setMessage('');
    setError('');
    setIsWorking(true);
    try {
      const response = await axios.get(`${API_BASE_URL}/auth/me`, {
        headers: { Authorization: `Bearer ${userToken}` },
      });
      const currentUser = response.data.data;
      await SecureStore.setItemAsync('user', JSON.stringify(currentUser));
      useAuthStore.setState({ user: currentUser });
      if (!currentUser.isEmailVerified) setMessage('Your email is not verified yet. Open the link we sent you first.');
    } catch {
      setError('Could not check verification status. Please try again.');
    } finally {
      setIsWorking(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.card}>
        <View style={styles.badge}><Text style={styles.badgeText}>@</Text></View>
        <Text style={styles.title}>Check your inbox</Text>
        <Text style={styles.description}>
          Verify {user?.email ?? 'your email address'} to unlock your account. Check your spam folder too.
        </Text>
        {message ? <Text style={styles.message}>{message}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <TouchableOpacity style={styles.primaryButton} onPress={requestNewEmail} disabled={isWorking}>
          {isWorking ? <ActivityIndicator color="#fff" /> : <Text style={styles.primaryText}>Resend verification email</Text>}
        </TouchableOpacity>
        <TouchableOpacity style={styles.secondaryButton} onPress={checkVerification} disabled={isWorking}>
          <Text style={styles.secondaryText}>I’ve verified — check again</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => void signOut()} disabled={isWorking} style={styles.signOut}>
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', backgroundColor: '#f6f6f3', padding: 24 },
  card: { backgroundColor: '#fff', borderRadius: 20, padding: 24, alignItems: 'center' },
  badge: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#e8ede4', alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#52664e', fontSize: 24, fontWeight: '700' },
  title: { marginTop: 18, fontSize: 23, fontWeight: '700', color: '#344737', textAlign: 'center' },
  description: { marginTop: 10, color: '#687267', fontSize: 14, lineHeight: 21, textAlign: 'center' },
  message: { marginTop: 14, color: '#34724a', textAlign: 'center', fontSize: 13 },
  error: { marginTop: 14, color: '#b42318', textAlign: 'center', fontSize: 13 },
  primaryButton: { width: '100%', marginTop: 22, padding: 13, borderRadius: 12, backgroundColor: '#344737', alignItems: 'center' },
  primaryText: { color: '#fff', fontWeight: '600', fontSize: 14 },
  secondaryButton: { width: '100%', marginTop: 10, padding: 13, borderRadius: 12, backgroundColor: '#f0f3ed', alignItems: 'center' },
  secondaryText: { color: '#52664e', fontWeight: '600', fontSize: 14 },
  signOut: { marginTop: 18, padding: 8 },
  signOutText: { color: '#777d74', fontSize: 13, fontWeight: '500' },
});
