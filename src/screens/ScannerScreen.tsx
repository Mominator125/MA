import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Dimensions } from 'react-native';
import { Camera, CameraView, BarcodeScanningResult } from 'expo-camera'; // Note: CameraView for SDK 51+, Camera for 50
import * as Haptics from 'expo-haptics';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  Easing,
  FadeInUp,
  FadeOutDown
} from 'react-native-reanimated';
import { biometricService } from '../services/biometricService';
import { cryptoService } from '../services/cryptoService';

const { width } = Dimensions.get('window');
const SCAN_SIZE = width * 0.7;

export default function ScannerScreen() {
  const [hasPermission, setHasPermission] = useState<boolean | null>(null);
  const [scanned, setScanned] = useState(false);
  const [status, setStatus] = useState<'IDLE' | 'PROCESSING' | 'SUCCESS' | 'ERROR'>('IDLE');

  // Animation Values
  const scanLine = useSharedValue(0);

  useEffect(() => {
    (async () => {
      const { status } = await Camera.requestCameraPermissionsAsync();
      setHasPermission(status === 'granted');
    })();

    // Start scanner animation
    scanLine.value = withRepeat(
      withTiming(SCAN_SIZE, { duration: 2000, easing: Easing.linear }),
      -1,
      true
    );
  }, []);

  const handleBarCodeScanned = async ({ data }: BarcodeScanningResult) => {
    if (scanned || status !== 'IDLE') return;

    try {
      // 1. Parse QR
      const payload = JSON.parse(data);
      if (payload.type !== 'zk-auth' || !payload.sessionId) return;

      setScanned(true);
      setStatus('PROCESSING');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // 2. Biometric Auth
      const privateKey = await biometricService.authenticateAndGetSecret();

      if (!privateKey) {
        throw new Error("Biometric Failed");
      }

      // 3. Generate ZKP
      const { proof, sessionId } = await cryptoService.generateProof(privateKey, payload.sessionId);

      // 4. Send to Relay/Backend
      // Replace with your actual PC IP address
      const API_URL = 'http://192.168.1.10:3000/api/login';

      const response = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, proof }),
      });

      if (response.ok) {
        setStatus('SUCCESS');
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      } else {
        throw new Error("Server rejected proof");
      }

    } catch (error) {
      console.error(error);
      setStatus('ERROR');
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } finally {
      // Reset scanner after delay
      setTimeout(() => {
        setScanned(false);
        setStatus('IDLE');
      }, 3000);
    }
  };

  const animatedLineStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scanLine.value }],
  }));

  if (hasPermission === null) return <View style={styles.container} />;
  if (hasPermission === false) return <Text>No access to camera</Text>;

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFillObject}
        onBarcodeScanned={scanned ? undefined : handleBarCodeScanned}
        barcodeScannerSettings={{
            barcodeTypes: ["qr"],
        }}
      />

      {/* Dark Overlay with cutout */}
      <View style={styles.overlay}>
        <View style={styles.overlayTop} />
        <View style={styles.row}>
          <View style={styles.overlaySide} />
          <View style={styles.scanWindow}>
            {/* Animated Laser Line */}
            <Animated.View style={[styles.laserLine, animatedLineStyle]} />

            {/* Corner Markers */}
            <View style={[styles.corner, styles.tl]} />
            <View style={[styles.corner, styles.tr]} />
            <View style={[styles.corner, styles.bl]} />
            <View style={[styles.corner, styles.br]} />
          </View>
          <View style={styles.overlaySide} />
        </View>
        <View style={styles.overlayBottom}>
           {/* Status Indicator */}
           {status !== 'IDLE' && (
            <Animated.View entering={FadeInUp} exiting={FadeOutDown} style={styles.statusPill}>
              <Text style={styles.statusText}>
                {status === 'PROCESSING' && "🔐 GENERATING ZK PROOF..."}
                {status === 'SUCCESS' && "🛡️ ACCESS GRANTED"}
                {status === 'ERROR' && "❌ AUTHENTICATION FAILED"}
              </Text>
            </Animated.View>
           )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' },
  overlay: { flex: 1 },
  overlayTop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)' },
  overlayBottom: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center' },
  overlaySide: { width: (width - SCAN_SIZE) / 2, backgroundColor: 'rgba(0,0,0,0.7)' },
  row: { flexDirection: 'row', height: SCAN_SIZE },
  scanWindow: { width: SCAN_SIZE, height: SCAN_SIZE, position: 'relative' },
  laserLine: { height: 2, backgroundColor: '#00ff9d', width: '100%', shadowColor: '#00ff9d', shadowRadius: 10, shadowOpacity: 1 },
  corner: { position: 'absolute', width: 20, height: 20, borderColor: '#00ff9d', borderWidth: 4 },
  tl: { top: 0, left: 0, borderRightWidth: 0, borderBottomWidth: 0 },
  tr: { top: 0, right: 0, borderLeftWidth: 0, borderBottomWidth: 0 },
  bl: { bottom: 0, left: 0, borderRightWidth: 0, borderTopWidth: 0 },
  br: { bottom: 0, right: 0, borderLeftWidth: 0, borderTopWidth: 0 },
  statusPill: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: '#1e293b',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: '#334155',
  },
  statusText: { color: '#fff', fontWeight: 'bold', fontSize: 14, letterSpacing: 1 }
});