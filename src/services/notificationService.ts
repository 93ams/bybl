let Notifications: any = null;

try {
  Notifications = require('expo-notifications');
  if (Notifications && typeof Notifications.setNotificationHandler === 'function') {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowAlert: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  }
} catch (e) {
  // Safe fallback
}

export async function requestNotificationPermissions(): Promise<boolean> {
  try {
    if (!Notifications || typeof Notifications.getPermissionsAsync !== 'function') return false;
    const { status: existingStatus } = await Notifications.getPermissionsAsync();
    let finalStatus = existingStatus;
    if (existingStatus !== 'granted' && typeof Notifications.requestPermissionsAsync === 'function') {
      const { status } = await Notifications.requestPermissionsAsync();
      finalStatus = status;
    }
    return finalStatus === 'granted';
  } catch (e) {
    return false;
  }
}

export async function scheduleLendingReminder(
  bookId: string,
  bookTitle: string,
  borrowerName: string,
  dueDateStr: string
): Promise<string | null> {
  try {
    if (!Notifications || typeof Notifications.scheduleNotificationAsync !== 'function') {
      return null;
    }

    const hasPermission = await requestNotificationPermissions();
    if (!hasPermission) return null;

    const dueDate = new Date(dueDateStr);
    if (isNaN(dueDate.getTime())) return null;

    const triggerDate = new Date(dueDate);
    triggerDate.setHours(9, 0, 0, 0);

    const now = new Date();
    if (triggerDate.getTime() <= now.getTime()) {
      triggerDate.setTime(now.getTime() + 60 * 1000);
    }

    const notificationId = await Notifications.scheduleNotificationAsync({
      content: {
        title: '⏰ Book Loan Due Reminder',
        body: `"${bookTitle}" lent to ${borrowerName} is due today!`,
        data: { bookId, borrowerName },
      },
      trigger: {
        date: triggerDate,
      } as any,
    });

    return notificationId;
  } catch (e) {
    return null;
  }
}

export async function cancelLendingReminder(notificationId?: string): Promise<void> {
  if (!notificationId) return;
  try {
    if (Notifications && typeof Notifications.cancelScheduledNotificationAsync === 'function') {
      await Notifications.cancelScheduledNotificationAsync(notificationId);
    }
  } catch (e) {
    // Ignore error silently
  }
}
