/**
 * English UI text: the source every other language is checked against.
 * Placeholders use {name}. Keep keys grouped by screen.
 */
export const EN_MESSAGES = {
  common: {
    ok: 'OK',
    save: 'Save Changes',
    cancel: 'Cancel',
    user: 'User',
    businessOwner: 'Business Owner',
    roles: { owner: 'Owner', employee: 'Employee', staff: 'Staff' },
  },
  language: {
    title: 'Language',
    description:
      'Choose the language for ServixOS. It changes the app, your emails and AI replies for your account only.',
    label: 'App language',
    updated: 'Language updated',
    failed: 'Could not change the language. Please try again.',
  },
  nav: {
    dashboard: 'Dashboard',
    operations: 'Operations',
    clients: 'Clients',
    requests: 'Requests',
    jobs: 'Jobs',
    invoices: 'Invoices',
    payments: 'Payments',
    team: 'Team',
    teams: 'Teams',
    roles: 'Roles',
    growth: 'Growth',
    myWebsite: 'My Website',
    reviews: 'Reviews',
    insightsAi: 'Insights & AI',
    aiInsights: 'AI Insights',
    aiAdvisor: 'AI Advisor',
    system: 'System',
    activityLogs: 'Activity Logs',
    settings: 'Settings',
    security: 'Security',
    support: 'Support',
  },
  sidebar: {
    lightMode: 'Light Mode',
    darkMode: 'Dark Mode',
    openMenu: 'Open menu',
    closeMenu: 'Close menu',
    signOut: 'Sign out',
    stillClockedInTitle: "You're still clocked in!",
    stillClockedInDescription: 'Please clock out before signing out of the application.',
  },
  header: {
    clockIn: 'Clock In',
    clockOut: 'Clock Out',
    takeBreak: 'Take Break',
    endBreak: 'End Break',
    clockedIn: 'Clocked In',
    onBreak: 'On Break',
    clockedOut: 'Clocked Out',
    allOnline: 'All Online ({count})',
    nobodyClockedIn: 'No one is currently clocked in.',
  },
  notifications: {
    title: 'Notifications',
    unreadLabel: 'Notifications, {count} unread',
    markAllRead: 'Mark all as read',
    empty: 'No notifications yet. New bookings and signed contracts will show up here.',
  },
  settings: {
    title: 'Settings',
    subtitle: 'Manage your business profile, notifications, and account.',
    tabs: {
      business: 'Business',
      notifications: 'Notifications',
      ai: 'AI',
      account: 'Account',
      subscription: 'Subscription',
    },
    business: {
      title: 'Business Profile',
      description:
        'Update your business information visible on invoices and client communications.',
      verified: 'Verified business — registered as {name}',
      name: 'Business Name',
      type: 'Business Type',
      descriptionLabel: 'Description',
      ownerOnly: 'Only the business owner can change the description.',
      saved: 'Profile updated',
      saveFailed: 'Failed to save profile',
    },
    notifications: {
      title: 'Notification Preferences',
      description: 'Choose which notifications you would like to receive.',
      saveFailed: 'Failed to save preference',
      email: 'Email Notifications',
      emailDescription:
        'Receive updates, announcements and your morning priorities email. Turning this off stops all of them.',
      inApp: 'In-app notifications',
      inAppDescription:
        'Pop-ups and the bell when a client books on your website. Turning this off stops them for everyone in your business.',
      newClient: 'New Client Alert',
      newClientDescription: 'Get notified when a new client is added to your account.',
      payment: 'Payment Alert',
      paymentDescription: 'Get notified when a payment is received or overdue.',
      sound: 'Sound alerts',
      soundDescription: 'Play a sound when a new notification pops up. Saved on this device only.',
      testSound: 'Test sound',
    },
    password: {
      mismatch: 'Passwords do not match',
      title: 'Update Password',
      description:
        'Change your account password. Use a strong password with at least 10 characters.',
      current: 'Current Password',
      new: 'New Password',
      confirm: 'Confirm Password',
      currentRequired: 'Current password is required',
      newRequired: 'New password is required',
      confirmRequired: 'Please confirm your password',
      wrongCurrent: 'Current password is incorrect',
      submit: 'Update Password',
      updated: 'Password updated',
      failed: 'Failed to update password',
    },
    deleteAccount: {
      title: 'Delete Account',
      description:
        'Permanently delete your account and all associated data. This action cannot be undone.',
      button: 'Delete Account',
      confirmTitle: 'Are you sure you want to perform this action?',
      confirmDescription:
        'This will permanently delete your account and all associated data. This action cannot be undone.',
      confirmButton: 'Yes, Delete',
      failed: 'Failed to delete account',
    },
  },
};

type Stringify<T> = {
  [K in keyof T]: T[K] extends string ? string : Stringify<T[K]>;
};

/** The shape every language's dictionary must match, key for key. */
export type Messages = Stringify<typeof EN_MESSAGES>;
