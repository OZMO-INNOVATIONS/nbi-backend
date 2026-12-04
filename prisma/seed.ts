import { BadgeType, InstitutionStatus, PostCategory, PostStatus, PrismaClient, UserRole, UserStatus } from '@prisma/client';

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

const DEFAULT_CLASSES = ['LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
const DEFAULT_DIVISIONS = ['A', 'B', 'C', 'D'];

const STARTER_INSTITUTIONS = [
  {
    name: 'Kendriya Vidyalaya Pangode',
    location: 'Pangode Military Camp, Thiruvananthapuram',
    city: 'Thiruvananthapuram',
    pincode: '695006',
    badgeColor: '#1E3A8A',
    institutionType: 'Higher Secondary School',
    institutionCode: 'NBI-SEED-KV01',
    isVerified: true,
    notices: [
      {
        category: PostCategory.announcements,
        badgeType: BadgeType.urgent,
        badgeText: '📌 URGENT',
        title: 'Annual Parent-Teacher Meeting Schedule',
        content:
          'Parents of Classes 1 to 12 are requested to attend the term PTM this Saturday between 9:30 AM and 1:00 PM in the respective classrooms.',
        isUrgent: true,
        isPinnedByAdmin: true,
        targetClass: null,
        targetDivision: null,
      },
      {
        category: PostCategory.homework,
        badgeType: BadgeType.homework,
        badgeText: 'HOMEWORK',
        title: 'Class 10 Mathematics Trigonometry Practice Sheet',
        content:
          'Complete Exercise 8.4 Questions 1 to 10 in the homework notebook and submit on Monday morning.',
        isUrgent: false,
        isPinnedByAdmin: false,
        targetClass: '10',
        targetDivision: 'A',
      },
    ],
  },
  {
    name: 'Oxford Public Senior Secondary School',
    location: 'MG Road, Indiranagar',
    city: 'Bengaluru',
    pincode: '560038',
    badgeColor: '#C2410C',
    institutionType: 'International School',
    institutionCode: 'NBI-SEED-OXF1',
    isVerified: true,
    notices: [
      {
        category: PostCategory.events,
        badgeType: BadgeType.events,
        badgeText: '🏆 EVENTS',
        title: 'Inter-House Science & Robotics Exhibition 2026',
        content:
          'Student project registrations for the annual Science & Robotics Expo are open until Friday. Contact your class science coordinator for team registration.',
        isUrgent: false,
        isPinnedByAdmin: false,
        targetClass: null,
        targetDivision: null,
      },
      {
        category: PostCategory.fees,
        badgeType: BadgeType.fees,
        badgeText: '💳 FEES',
        title: 'Term 2 Tuition & Bus Fee Reminder',
        content:
          'Kindly settle the Term 2 school and transport fee before the 15th of this month through the school fee portal to avoid late fees.',
        isUrgent: false,
        isPinnedByAdmin: false,
        targetClass: null,
        targetDivision: null,
      },
    ],
  },
  {
    name: 'St. Marys Higher Secondary School',
    location: 'Pattom Palace Road',
    city: 'Thiruvananthapuram',
    pincode: '695004',
    badgeColor: '#047857',
    institutionType: 'High School & Primary',
    institutionCode: 'NBI-SEED-STM1',
    isVerified: true,
    notices: [
      {
        category: PostCategory.announcements,
        badgeType: BadgeType.announcement,
        badgeText: '📢 ANNOUNCEMENT',
        title: 'School Uniform & Winter Blazer Guidelines',
        content:
          'Students may wear the navy school sweater or blazer during morning assembly hours from next week onwards.',
        isUrgent: false,
        isPinnedByAdmin: false,
        targetClass: null,
        targetDivision: null,
      },
    ],
  },
];

const STARTER_SPONSORED_ADS = [
  {
    title: 'NBI Smart School Uniform & Book Kit',
    description: 'Order verified school notebooks, bags, and stationery kits delivered home.',
    mediaUrl: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?auto=format&fit=crop&w=1000&q=80',
    thumbnailUrl: null,
    isVideo: false,
    actionText: 'Explore Store',
    actionUrl: 'https://noticeboardindia.in',
    discountTag: '20% OFF',
    sortOrder: 1,
    isActive: true,
  },
  {
    title: 'Board Exam Question Bank 2026',
    description: 'Chapter-wise CBSE & ICSE solved papers curated by senior educators.',
    mediaUrl: 'https://images.unsplash.com/photo-1456513080510-7bf3a84b82f8?auto=format&fit=crop&w=1000&q=80',
    thumbnailUrl: null,
    isVideo: false,
    actionText: 'View Syllabus Pack',
    actionUrl: 'https://noticeboardindia.in',
    discountTag: 'NEW EDITION',
    sortOrder: 2,
    isActive: true,
  },
];

async function main(): Promise<void> {
  await prisma.rolePermission.createMany({
    data: DEFAULT_ROLE_PERMISSIONS,
    skipDuplicates: true,
  });

  await Promise.all(
    DEFAULT_COMMUNITY_LINKS.map((link) =>
      prisma.communityLink.upsert({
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
      }),
    ),
  );

  await Promise.all(
    DEFAULT_APP_CONFIGS.map((cfg) =>
      prisma.appConfiguration.upsert({
        where: { key: cfg.key },
        update: {},
        create: {
          key: cfg.key,
          value: cfg.value as never,
          description: cfg.description,
          isPublic: cfg.isPublic,
        },
      }),
    ),
  );

  // Ensure starter system institution admin for seeded sample notices
  const systemAdmin = await prisma.user.upsert({
    where: { phone: '9000000001' },
    update: {},
    create: {
      fullName: 'NBI Academic Desk',
      email: 'desk@noticeboardindia.in',
      phone: '9000000001',
      countryCode: '+91',
      role: UserRole.institution,
      isVerified: true,
      status: UserStatus.active,
      statusLabel: 'Verified Institution',
      termsAcceptedAt: new Date(),
      profile: { create: { designation: 'Academic Coordinator' } },
      settings: { create: {} },
      notificationPreference: { create: {} },
    },
  });

  // Ensure starter verified institutions, classes, divisions, and sample notices
  for (const seedInst of STARTER_INSTITUTIONS) {
    const institution = await prisma.institution.upsert({
      where: { institutionCode: seedInst.institutionCode },
      update: {
        name: seedInst.name,
        location: seedInst.location,
        city: seedInst.city,
        pincode: seedInst.pincode,
        badgeColor: seedInst.badgeColor,
        institutionType: seedInst.institutionType,
        isVerified: seedInst.isVerified,
        status: InstitutionStatus.active,
      },
      create: {
        name: seedInst.name,
        location: seedInst.location,
        city: seedInst.city,
        pincode: seedInst.pincode,
        badgeColor: seedInst.badgeColor,
        institutionType: seedInst.institutionType,
        institutionCode: seedInst.institutionCode,
        isVerified: seedInst.isVerified,
        status: InstitutionStatus.active,
      },
    });

    await prisma.institutionClass.createMany({
      data: DEFAULT_CLASSES.map((name, i) => ({
        institutionId: institution.id,
        name,
        sortOrder: i + 1,
        isActive: true,
      })),
      skipDuplicates: true,
    });

    await prisma.institutionDivision.createMany({
      data: DEFAULT_DIVISIONS.map((name, i) => ({
        institutionId: institution.id,
        name,
        sortOrder: i + 1,
        isActive: true,
      })),
      skipDuplicates: true,
    });

    const existingNoticeCount = await prisma.post.count({
      where: { institutionId: institution.id, deletedAt: null },
    });
    if (existingNoticeCount === 0) {
      await prisma.post.createMany({
        data: seedInst.notices.map((notice) => ({
          institutionId: institution.id,
          authorId: systemAdmin.id,
          category: notice.category,
          badgeType: notice.badgeType,
          badgeText: notice.badgeText,
          title: notice.title,
          content: notice.content,
          targetClass: notice.targetClass,
          targetDivision: notice.targetDivision,
          isUrgent: notice.isUrgent,
          isPinnedByAdmin: notice.isPinnedByAdmin,
          status: PostStatus.published,
        })),
      });
    }
  }

  const existingAdsCount = await prisma.sponsoredAd.count();
  if (existingAdsCount === 0) {
    await prisma.sponsoredAd.createMany({
      data: STARTER_SPONSORED_ADS,
    });
  }

  console.log(
    'Seed completed: role permissions, community links, app configurations, starter institutions, notices, and ads ensured.',
  );
}

main()
  .catch((err) => {
    console.error('Seed failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
