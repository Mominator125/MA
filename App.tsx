import React, { useState, useEffect } from 'react';
import { View, Text, SafeAreaView, TouchableOpacity, StyleSheet, StatusBar } from 'react-native';
import ScannerScreen from './src/screens/ScannerScreen';
import { biometricService } from './src/services/biometricService';
import { cryptoService } from './src/services/cryptoService';
import * as Clipboard from 'expo-clipboard';

export default function App() {
  const [isRegistered, setIsRegistered] = useState(false);
  const [loading, setLoading] = useState(true);
  const [pubKey, setPubKey] = useState<string | null>(null);

  useEffect(() => {
    checkRegistration();
  }, []);

  const checkRegistration = async () => {
    const registered = await biometricService.isRegistered();
    setIsRegistered(registered);
    setLoading(false);
  };

  const handleRegistration = async () => {
    // 1. Generate Keys
    const identity = cryptoService.generateIdentity();

    // 2. Auth to save
    const authSuccess = await biometricService.authenticateAndGetSecret(); // Just used to trigger prompt in this logic, slightly hacked for MVP
    // Actually, let's just trigger a save wrapper that prompts:

    try {
        await biometricService.saveSecret(identity.privateKey);

        // Show public key to user
        const pubKeyString = JSON.stringify(identity.publicKey, null, 2);
        setPubKey(pubKeyString);
        setIsRegistered(true);
    } catch (e) {
        alert("Failed to save identity");
    }
  };

  const copyToClipboard = async () => {
    if (pubKey) {
      await Clipboard.setStringAsync(pubKey);
      alert('Public Key Copied! Register this on your server.');
    }
  };

  if (loading) return <View style={styles.center}><Text style={styles.text}>Booting ZK-Auth...</Text></View>;

  // === REGISTRATION VIEW ===
  if (!isRegistered || pubKey) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="light-content" />
        <View style={styles.content}>
          <Text style={styles.title}>ZK-AUTH</Text>
          <Text style={styles.subtitle}>Zero Knowledge Authenticator</Text>

          <View style={styles.card}>
            {pubKey ? (
              <>
                <Text style={styles.label}>IDENTITY CREATED</Text>
                <Text style={styles.description}>
                  Register these keys with your backend server.
                </Text>
                <View style={styles.codeBlock}>
                  <Text style={styles.code}>{pubKey}</Text>
                </View>
                <TouchableOpacity style={styles.button} onPress={copyToClipboard}>
                  <Text style={styles.btnText}>COPY PUBLIC KEY</Text>
                </TouchableOpacity>
                <TouchableOpacity style={[styles.button, styles.secondaryBtn]} onPress={() => setPubKey(null)}>
                  <Text style={styles.btnText}>ENTER SCANNER MODE</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <Text style={styles.label}>NEW DEVICE DETECTED</Text>
                <Text style={styles.description}>
                  Initialize your cryptographic identity. This will generate a high-entropy keypair securely on this device.
                </Text>
                <TouchableOpacity style={styles.button} onPress={handleRegistration}>
                  <Text style={styles.btnText}>INITIALIZE IDENTITY</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // === SCANNER VIEW ===
  return <ScannerScreen />;
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  center: { flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' },
  content: { flex: 1, padding: 24, justifyContent: 'center' },
  title: { fontSize: 32, fontWeight: '900', color: '#fff', textAlign: 'center', letterSpacing: 2 },
  subtitle: { fontSize: 14, color: '#94a3b8', textAlign: 'center', marginBottom: 40, textTransform: 'uppercase', letterSpacing: 1 },
  card: { backgroundColor: '#1e293b', padding: 24, borderRadius: 16, borderColor: '#334155', borderWidth: 1 },
  label: { color: '#38bdf8', fontWeight: 'bold', fontSize: 12, marginBottom: 8 },
  description: { color: '#cbd5e1', marginBottom: 20, lineHeight: 22 },
  codeBlock: { backgroundColor: '#0f172a', padding: 12, borderRadius: 8, marginBottom: 20 },
  code: { color: '#22d3ee', fontFamily: 'Courier', fontSize: 10 },
  button: { backgroundColor: '#3b82f6', padding: 16, borderRadius: 12, alignItems: 'center', marginBottom: 12 },
  secondaryBtn: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#475569' },
  btnText: { color: '#fff', fontWeight: 'bold', letterSpacing: 1 },
  text: { color: '#fff' }
});