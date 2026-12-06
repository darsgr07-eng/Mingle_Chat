import { useCallback, useEffect, useState } from 'react';
import { auth } from '../lib/firebase';
import { subscribeUserToBackgroundPush } from '../lib/push';

export type PermissionStatusState = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface AppPermissionsState {
  microphone: PermissionStatusState;
  camera: PermissionStatusState;
  notifications: PermissionStatusState;
  geolocation: PermissionStatusState;
  storage: PermissionStatusState;
  allGranted: boolean;
  loading: boolean;
}

export function useAppPermissions() {
  const [permissions, setPermissions] = useState<AppPermissionsState>({
    microphone: 'prompt',
    camera: 'prompt',
    notifications: 'prompt',
    geolocation: 'prompt',
    storage: 'prompt',
    allGranted: false,
    loading: true,
  });

  const checkPermissions = useCallback(async () => {
    if (typeof window === 'undefined') return;

    let micStatus: PermissionStatusState = 'prompt';
    let camStatus: PermissionStatusState = 'prompt';
    let notifStatus: PermissionStatusState = 'prompt';
    let geoStatus: PermissionStatusState = 'prompt';
    let storageStatus: PermissionStatusState = 'prompt';

    // 1. Notifications
    if ('Notification' in window) {
      notifStatus = Notification.permission as PermissionStatusState;
    } else {
      notifStatus = 'unsupported';
    }

    // 2. Query Permissions API if supported
    if (navigator.permissions && navigator.permissions.query) {
      try {
        const micQuery = await navigator.permissions.query({
          name: 'microphone' as PermissionName,
        });
        micStatus = micQuery.state as PermissionStatusState;
        micQuery.onchange = () => {
          setPermissions((prev) => ({
            ...prev,
            microphone: micQuery.state as PermissionStatusState,
          }));
        };
      } catch {
        // Fallback for browsers that don't support microphone query
      }

      try {
        const camQuery = await navigator.permissions.query({
          name: 'camera' as PermissionName,
        });
        camStatus = camQuery.state as PermissionStatusState;
        camQuery.onchange = () => {
          setPermissions((prev) => ({
            ...prev,
            camera: camQuery.state as PermissionStatusState,
          }));
        };
      } catch {
        // Fallback
      }

      try {
        const geoQuery = await navigator.permissions.query({
          name: 'geolocation' as PermissionName,
        });
        geoStatus = geoQuery.state as PermissionStatusState;
        geoQuery.onchange = () => {
          setPermissions((prev) => ({
            ...prev,
            geolocation: geoQuery.state as PermissionStatusState,
          }));
        };
      } catch {
        // Fallback
      }
    }

    // 3. Storage persistence check
    if (navigator.storage && navigator.storage.persisted) {
      try {
        const isPersisted = await navigator.storage.persisted();
        storageStatus = isPersisted ? 'granted' : 'prompt';
      } catch {
        storageStatus = 'prompt';
      }
    }

    const allGranted =
      micStatus === 'granted' &&
      camStatus === 'granted' &&
      (notifStatus === 'granted' || notifStatus === 'unsupported') &&
      geoStatus === 'granted';

    setPermissions({
      microphone: micStatus,
      camera: camStatus,
      notifications: notifStatus,
      geolocation: geoStatus,
      storage: storageStatus,
      allGranted,
      loading: false,
    });
  }, []);

  useEffect(() => {
    checkPermissions();
  }, [checkPermissions]);

  // Request Microphone
  const requestMicrophone = async (): Promise<boolean> => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert('Media devices not supported on this browser.');
        return false;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.getTracks().forEach((track) => track.stop());
      setPermissions((prev) => ({ ...prev, microphone: 'granted' }));
      return true;
    } catch {
      setPermissions((prev) => ({ ...prev, microphone: 'denied' }));
      return false;
    }
  };

  // Request Camera
  const requestCamera = async (): Promise<boolean> => {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert('Camera not supported on this browser.');
        return false;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      stream.getTracks().forEach((track) => track.stop());
      setPermissions((prev) => ({ ...prev, camera: 'granted' }));
      return true;
    } catch {
      setPermissions((prev) => ({ ...prev, camera: 'denied' }));
      return false;
    }
  };

  // Request Notifications
  const requestNotifications = async (): Promise<boolean> => {
    try {
      if (!('Notification' in window)) {
        return false;
      }
      const perm = await Notification.requestPermission();
      setPermissions((prev) => ({
        ...prev,
        notifications: perm as PermissionStatusState,
      }));
      if (perm === 'granted' && auth.currentUser) {
        auth.currentUser
          .getIdToken()
          .then((token) =>
            subscribeUserToBackgroundPush(token, { promptIfNeeded: false })
          )
          .catch(() => undefined);
      }
      return perm === 'granted';
    } catch {
      return false;
    }
  };

  // Request Geolocation
  const requestGeolocation = async (): Promise<boolean> => {
    try {
      if (!navigator.geolocation) return false;
      return new Promise<boolean>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          () => {
            setPermissions((prev) => ({ ...prev, geolocation: 'granted' }));
            resolve(true);
          },
          () => {
            setPermissions((prev) => ({ ...prev, geolocation: 'denied' }));
            resolve(false);
          },
          { timeout: 8000 }
        );
      });
    } catch {
      return false;
    }
  };

  // Request Storage Persistence
  const requestStorage = async (): Promise<boolean> => {
    try {
      if (navigator.storage && navigator.storage.persist) {
        const persisted = await navigator.storage.persist();
        setPermissions((prev) => ({
          ...prev,
          storage: persisted ? 'granted' : 'denied',
        }));
        return persisted;
      }
      return false;
    } catch {
      return false;
    }
  };

  // Request All Permissions Sequentially
  const requestAllPermissions = async () => {
    await requestMicrophone();
    await requestCamera();
    await requestNotifications();
    await requestGeolocation();
    await requestStorage();
    await checkPermissions();
  };

  return {
    permissions,
    checkPermissions,
    requestMicrophone,
    requestCamera,
    requestNotifications,
    requestGeolocation,
    requestStorage,
    requestAllPermissions,
  };
}
