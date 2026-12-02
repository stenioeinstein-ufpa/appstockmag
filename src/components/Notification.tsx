// src/components/Notification.tsx
'use client';

import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { MdInfoOutline, MdCheckCircle, MdError, MdWarning } from 'react-icons/md';

// Define types for notification
type NotificationType = 'info' | 'success' | 'error' | 'warning';

interface Notification {
  id: string;
  message: string;
  type: NotificationType;
  duration?: number; // Duration in milliseconds, 0 for sticky
}

// Define the context value type
interface NotificationContextType {
  addNotification: (message: string, type?: NotificationType, duration?: number) => void;
}

// Create the context
const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

// Custom hook to use the notification system
export const useNotification = () => {
  const context = useContext(NotificationContext);
  if (context === undefined) {
    throw new Error('useNotification must be used within a NotificationProvider');
  }
  return context;
};

// Notification component to display individual notifications
const NotificationItem: React.FC<{ notification: Notification; onDismiss: (id: string) => void }> = ({ notification, onDismiss }) => {
  const Icon = {
    info: MdInfoOutline,
    success: MdCheckCircle,
    error: MdError,
    warning: MdWarning,
  }[notification.type];

  const bgColor = {
    info: 'bg-blue-500',
    success: 'bg-green-500',
    error: 'bg-red-500',
    warning: 'bg-yellow-700',
  }[notification.type];

  useEffect(() => {
    if (notification.duration && notification.duration > 0) {
      const timer = setTimeout(() => {
        onDismiss(notification.id);
      }, notification.duration);
      return () => clearTimeout(timer);
    }
  }, [notification.id, notification.duration, onDismiss]);

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 50, scale: 0.3 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, scale: 0.5, transition: { duration: 0.2 } }}
      className={`flex items-center gap-2 ${bgColor} text-white p-4 rounded-lg shadow-lg mb-2 max-w-sm w-full`}
    >
      {Icon && <Icon size={24} />}
      <p className="flex-grow text-sm">{notification.message}</p>
      {notification.duration === 0 && (
        <button onClick={() => onDismiss(notification.id)} className="ml-2 text-white opacity-75 hover:opacity-100">
          &times;
        </button>
      )}
    </motion.div>
  );
};

// Notification Provider component
export const NotificationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [notifications, setNotifications] = useState<Notification[]>([]);

  // DEPENDENCY ARRAY CHANGE HERE: Add setNotifications
  const addNotification = useCallback((message: string, type: NotificationType = 'info', duration: number = 3000) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 9);
    const newNotification: Notification = { id, message, type, duration };
    setNotifications((prevNotifications) => [...prevNotifications, newNotification]);
  }, [setNotifications]); // <--- Changed from [] to [setNotifications]

  const removeNotification = useCallback((id: string) => {
    setNotifications((prevNotifications) => prevNotifications.filter((notif) => notif.id !== id));
  }, []); // This one is fine with empty, as setNotifications is stable.

  return (
    <NotificationContext.Provider value={{ addNotification }}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end">
        <AnimatePresence>
          {notifications.map((notif) => (
            <NotificationItem key={notif.id} notification={notif} onDismiss={removeNotification} />
          ))}
        </AnimatePresence>
      </div>
    </NotificationContext.Provider>
  );
};