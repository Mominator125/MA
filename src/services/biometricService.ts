import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { Alert } from 'react-native';

const KEY_ALIAS = 'zk_auth_private_key';

export const biometricService = {
  /**
   * Checks if hardware is available
   */
  checkAvailability: async (): Promise<boolean> => {
    const compatible = await LocalAuthentication.hasHardwareAsync();
    const enrolled = await LocalAuthentication.isEnrolledAsync();
    return compatible && enrolled;
  },

  /**
   * Authenticates user and retrieves the Private Key
   */
  authenticateAndGetSecret: async (): Promise<string | null> => {
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Authorize ZK Login',
        fallbackLabel: 'Use Passcode',
        disableDeviceFallback: false,
      });

      if (result.success) {
        // Only fetch from SecureStore after biometric success
        const secret = await SecureStore.getItemAsync(KEY_ALIAS);
        return secret;
      } else {
        return null;
      }
    } catch (error) {
      console.error('Biometric Error:', error);
      return null;
    }
  },

  /**
   * Stores the Private Key securely
   */
  saveSecret: async (key: string): Promise<void> => {
    await SecureStore.setItemAsync(KEY_ALIAS, key, {
      keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },

  /**
   * Check if user is already registered locally
   */
  isRegistered: async (): Promise<boolean> => {
    const secret = await SecureStore.getItemAsync(KEY_ALIAS);
    return !!secret;
  },

  /**
   * Clear storage (for debugging/reset)
   */
  resetIdentity: async () => {
    await SecureStore.deleteItemAsync(KEY_ALIAS);
  }
};