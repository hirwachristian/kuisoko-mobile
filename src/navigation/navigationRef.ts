import { createNavigationContainerRef } from '@react-navigation/native';

// A module-level ref so code outside the component tree can still navigate
export const navigationRef = createNavigationContainerRef();

/** Routes a tapped push notification to the screen it's about */
export function navigateFromNotificationData(data: Record<string, unknown> | undefined) {
  if (!data || !navigationRef.isReady()) return;
  // The ref is intentionally untyped
  const navigate = navigationRef.navigate as (name: string, params?: object) => void;
  if (data.type === 'order-status' && typeof data.orderId === 'string') {
    navigate('OrderDetail', { orderId: data.orderId });
  } else if (data.type === 'chat-message') {
    navigate('Chat');
  }
}
