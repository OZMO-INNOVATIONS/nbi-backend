import { PrismaClient, UserRole } from '@prisma/client';

const prisma = new PrismaClient();

const DEFAULT_ROLE_PERMISSIONS: Array<{
  role: UserRole;
  permission: string;
  description: string;
}> = [
  // Super Admin
  { role: 'super_admin', permission: 'admin:dashboard:read', description: 'View global platform statistics' },
  { role: 'super_admin', permission: 'admin:users:manage', description: 'Manage all users and roles' },
  { role: 'super_admin', permission: 'admin:institutions:manage', description: 'Approve, suspend, and manage institutions' },
  { role: 'super_admin', permission: 'admin:workspaces:manage', description: 'Manage all workspaces' },
  { role: 'super_admin', permission: 'admin:reports:manage', description: 'Moderate reported posts' },
  { role: 'super_admin', permission: 'admin:ads:manage', description: 'Create, edit, and delete sponsored ads' },
  { role: 'super_admin', permission: 'admin:community:manage', description: 'Manage community links' },
  { role: 'super_admin', permission: 'admin:config:manage', description: 'Manage platform configurations' },
  { role: 'super_admin', permission: 'admin:audit:read', description: 'Read platform audit logs' },
  { role: 'super_admin', permission: 'post:create', description: 'Create posts' },
  { role: 'super_admin', permission: 'post:update', description: 'Update posts' },
  { role: 'super_admin', permission: 'post:delete', description: 'Delete posts' },
  { role: 'super_admin', permission: 'post:pin_admin', description: 'Pin posts at institution level' },

  // Institution Admin
  { role: 'institution', permission: 'workspace:create', description: 'Create an institution workspace' },
  { role: 'institution', permission: 'workspace:manage', description: 'Manage own institution workspace and members' },
  { role: 'institution', permission: 'post:create', description: 'Create institution announcements and notices' },
  { role: 'institution', permission: 'post:update', description: 'Edit posts in managed institution' },
  { role: 'institution', permission: 'post:delete', description: 'Delete/archive posts in managed institution' },
  { role: 'institution', permission: 'post:pin_admin', description: 'Pin posts for institution' },
  { role: 'institution', permission: 'post:interact', description: 'Like, bookmark, pin, and report posts' },
  { role: 'institution', permission: 'media:upload', description: 'Upload logos and notice attachments' },

  // Teacher
  { role: 'teacher', permission: 'institution:follow', description: 'Follow institutions and configure class/division' },
  { role: 'teacher', permission: 'post:create', description: 'Create class homework, events, and notices' },
  { role: 'teacher', permission: 'post:update', description: 'Edit own authored posts' },
  { role: 'teacher', permission: 'post:delete', description: 'Delete own authored posts' },
  { role: 'teacher', permission: 'post:interact', description: 'Like, bookmark, pin, and report posts' },
  { role: 'teacher', permission: 'media:upload', description: 'Upload notice attachments and avatars' },

  // Parent
  { role: 'parent', permission: 'institution:follow', description: 'Follow institutions and configure class/division' },
  { role: 'parent', permission: 'post:interact', description: 'Like, bookmark, pin, and report posts' },
  { role: 'parent', permission: 'media:upload', description: 'Upload profile avatar' },

  // Student
  { role: 'student', permission: 'institution:follow', description: 'Follow institutions and configure class/division' },
  { role: 'student', permission: 'post:interact', description: 'Like, bookmark, pin, and report posts' },
  { role: 'student', permission: 'media:upload', description: 'Upload profile avatar' },
];

const DEFAULT_COMMUNITY_LINKS = [
  {
    platform: 'whatsapp',
    title: 'WhatsApp Channel',
    subtitle: '50k+ Members',
    url: 'https://whatsapp.com/channel/noticeboardindia',
    iconKey: 'whatsapp',
    sortOrder: 1,
    isActive: true,
  },
  {
    platform: 'telegram',
    title: 'Telegram Updates',
    subtitle: 'Instant Alerts',
    url: 'https://t.me/noticeboardindia',
    iconKey: 'telegram',
    sortOrder: 2,
    isActive: true,
  },
  {
    platform: 'instagram',
    title: 'Instagram',
    subtitle: '@NoticeBoardIndia',
    url: 'https://instagram.com/NoticeBoardIndia',
    iconKey: 'instagram',
    sortOrder: 3,
    isActive: true,
  },
];

const DEFAULT_APP_CONFIGS = [
  {
    key: 'student_role_enabled',
    value: true,
    description: 'Controls whether student role features are enabled',
    isPublic: true,
  },
  {
    key: 'otp_config',
    value: { length: 4, expirySeconds: 300, resendCooldownSeconds: 30 },
    description: 'Client-facing OTP UX timers',
    isPublic: true,
  },
  {
    key: 'feed_categories',
    value: [
      { key: 'all', label: 'All' },
      { key: 'announcements', label: 'Announcements' },
      { key: 'homework', label: 'Homework' },
      { key: 'events', label: 'Events' },
      { key: 'fees', label: 'Fees' },
    ],
    description: 'Active feed filter chips',
    isPublic: true,
  },
];

async function main(): Promise<void> {
  for (const rp of DEFAULT_ROLE_PERMISSIONS) {
    await prisma.rolePermission.upsert({
      where: {
        role_permission: {
          role: rp.role,
          permission: rp.permission,
        },
      },
      update: { description: rp.description },
      create: rp,
    });
  }

  for (const link of DEFAULT_COMMUNITY_LINKS) {
    await prisma.communityLink.upsert({
      where: { platform: link.platform },
      update: {
        title: link.title,
        subtitle: link.subtitle,
        url: link.url,
        iconKey: link.iconKey,
        sortOrder: link.sortOrder,
        isActive: link.isActive,
      },
      create: link,
    });
  }

  for (const cfg of DEFAULT_APP_CONFIGS) {
    await prisma.appConfiguration.upsert({
      where: { key: cfg.key },
      update: {},
      create: {
        key: cfg.key,
        value: cfg.value as never,
        description: cfg.description,
        isPublic: cfg.isPublic,
      },
    });
  }

  console.log('Seed completed: role permissions, community links, and app configurations ensured.');
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
