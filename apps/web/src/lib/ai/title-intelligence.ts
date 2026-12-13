import { z } from 'zod';
import { WEBSITE_CATEGORIES, type WebsiteCategory } from './website-blueprint';

export const APPLICATION_DOMAINS = [
  'hospital',
  'restaurant',
  'college',
  'ecommerce',
  'online_learning',
  'travel',
  'job_portal',
  'real_estate',
  'event',
  'gym',
  'library',
  'hotel',
  'portfolio',
  'business',
  'saas',
  'photography',
  'personal',
  'general',
] as const;

export type ApplicationDomain = (typeof APPLICATION_DOMAINS)[number];

export const applicationDomainSchema = z.enum(APPLICATION_DOMAINS);

export const userRoleDefinitionSchema = z.object({
  key: z.string().trim().min(1).max(32),
  label: z.string().trim().min(1).max(60),
  permissions: z.array(z.string().trim().min(1).max(80)).min(1).max(12),
});

export const discoveredModuleSchema = z.object({
  id: z.string().trim().min(1).max(40),
  name: z.string().trim().min(2).max(80),
  category: z.enum(['public', 'workflow', 'commerce', 'admin', 'analytics']),
  description: z.string().trim().min(5).max(240),
  primaryEntity: z.string().trim().min(1).max(40),
  workflows: z.array(z.string().trim().min(2).max(100)).min(1).max(8),
});

export const entityFieldSchema = z.object({
  name: z.string().trim().min(1).max(40),
  type: z.enum(['string', 'number', 'boolean', 'date', 'email', 'enum', 'array']),
  required: z.boolean().default(false),
  indexed: z.boolean().default(false),
});

export const databaseEntitySchema = z.object({
  name: z.string().trim().min(1).max(40),
  label: z.string().trim().min(1).max(60),
  collectionPath: z.string().trim().min(1).max(160),
  kind: z.enum(['catalog', 'submission', 'user_state']),
  fields: z.array(entityFieldSchema).min(2).max(16),
  seedRecords: z.array(z.record(z.string(), z.unknown())).max(12).default([]),
});

export const apiEndpointSpecSchema = z.object({
  method: z.enum(['GET', 'POST', 'PATCH', 'DELETE']),
  path: z.string().trim().min(1).max(140),
  auth: z.enum(['public_read', 'public_submit', 'admin_or_workspace_demo', 'owner_only']),
  description: z.string().trim().min(4).max(180),
});

export const architecturePageSchema = z.object({
  id: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(40),
  path: z.string().trim().min(1).max(80),
  purpose: z.string().trim().min(4).max(200),
  modules: z.array(z.string().trim().min(1).max(60)).min(1).max(12),
});

export const integrationStatusSchema = z.object({
  name: z.string().trim().min(1).max(80),
  status: z.enum(['live', 'demo_mode', 'requires_config']),
  details: z.string().trim().min(4).max(220),
});

export const projectUnderstandingSchema = z.object({
  projectPurpose: z.string().trim().min(8).max(320),
  targetUsers: z.array(z.string().trim().min(2).max(80)).min(1).max(8),
  problemsSolved: z.array(z.string().trim().min(4).max(160)).min(2).max(8),
  designDirection: z.string().trim().min(6).max(200),
});

export const applicationArchitectureSchema = z.object({
  version: z.literal(1).default(1),
  projectTitle: z.string().trim().min(1).max(100),
  domain: applicationDomainSchema,
  mappedCategory: z.enum(WEBSITE_CATEGORIES),
  complexity: z.enum(['website', 'fullstack_app']),
  understanding: projectUnderstandingSchema,
  userRoles: z.array(userRoleDefinitionSchema).min(2).max(6),
  modules: z.array(discoveredModuleSchema).min(3).max(16),
  databaseSchema: z.array(databaseEntitySchema).min(2).max(8),
  apiEndpoints: z.array(apiEndpointSpecSchema).min(3).max(16),
  pages: z.array(architecturePageSchema).min(1).max(8),
  uiComponents: z.array(z.string().trim().min(2).max(80)).min(4).max(20),
  validationRules: z.array(z.string().trim().min(4).max(180)).min(2).max(12),
  securityRequirements: z.array(z.string().trim().min(4).max(180)).min(2).max(10),
  frontendArchitecture: z.string().trim().min(10).max(260),
  backendArchitecture: z.string().trim().min(10).max(260),
  availableIntegrations: z.array(integrationStatusSchema).min(2).max(8),
  primaryCatalogEntity: z.string().trim().min(1).max(40),
  primarySubmissionEntity: z.string().trim().min(1).max(40),
  workflowStatuses: z.array(z.string().trim().min(1).max(32)).min(2).max(6),
  actionButtonLabel: z.string().trim().min(2).max(40),
  submissionFormHeading: z.string().trim().min(2).max(80),
  themePalette: z.object({
    primaryColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    accentColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    surfaceColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    textColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    mode: z.enum(['dark', 'light']),
  }),
});

export type ApplicationArchitecture = z.infer<typeof applicationArchitectureSchema>;

export function inferApplicationDomainFromTitle(
  projectTitle: string,
  optionalPrompt = '',
  explicitCategory?: 'auto' | WebsiteCategory,
): ApplicationDomain {
  const text = `${projectTitle} ${optionalPrompt}`.toLowerCase();

  if (
    /\b(hospital|clinic|patient|doctor|medical|pharmacy|opd|cardiology|emr|ehr|appointment)\b/.test(
      text,
    )
  ) {
    return 'hospital';
  }
  if (
    /\b(restaurant|bistro|cafe|coffee|bakery|kitchen|dining|food\s+order|menu|chef|catering|pizzeria|eatery)\b/.test(
      text,
    )
  ) {
    return 'restaurant';
  }
  if (
    /\b(college|university|campus|school|faculty|semester|admissions|department|academic)\b/.test(
      text,
    )
  ) {
    return 'college';
  }
  if (
    /\b(e-commerce|ecommerce|store|storefront|shop|marketplace|retail|merch|cart|wishlist|apparel)\b/.test(
      text,
    )
  ) {
    return 'ecommerce';
  }
  if (
    /\b(learning|lms|course|courses|e-learning|bootcamp|tutor|mooc|academy|quiz|lesson)\b/.test(
      text,
    )
  ) {
    return 'online_learning';
  }
  if (/\b(travel|tour|tours|itinerary|vacation|expedition|trip|flight|holiday)\b/.test(text)) {
    return 'travel';
  }
  if (/\b(job|jobs|career|careers|recruit|recruiter|hiring|candidate|resume|talent)\b/.test(text)) {
    return 'job_portal';
  }
  if (
    /\b(real\s+estate|property|properties|apartment|housing|villa|broker|rental|mls|estate)\b/.test(
      text,
    )
  ) {
    return 'real_estate';
  }
  if (
    /\b(event|conference|summit|festival|meetup|concert|symposium|ticket|expo|wedding)\b/.test(text)
  ) {
    return 'event';
  }
  if (/\b(gym|fitness|crossfit|trainer|workout|yoga|membership|pilates|wellness)\b/.test(text)) {
    return 'gym';
  }
  if (/\b(library|book|books|isbn|borrow|catalog|circulation|archive)\b/.test(text)) {
    return 'library';
  }
  if (
    /\b(hotel|resort|room\s+booking|suite|hospitality|inn|stay|check-in|concierge)\b/.test(text)
  ) {
    return 'hotel';
  }
  if (/\b(portfolio|developer|engineer|designer|freelance|resume|cv|architect)\b/.test(text)) {
    return 'portfolio';
  }
  if (/\b(photography|photographer|photo\s+studio|portrait|gallery|shoots|camera)\b/.test(text)) {
    return 'photography';
  }
  if (/\b(saas|software|platform|analytics|cloud|automation|dashboard|api|startup)\b/.test(text)) {
    return 'saas';
  }
  if (/\b(personal|blog|journal|author|writer|creator)\b/.test(text)) {
    return 'personal';
  }
  if (/\b(business|company|corporate|enterprise|agency|consulting|firm|advisory)\b/.test(text)) {
    return 'business';
  }

  if (explicitCategory && explicitCategory !== 'auto') {
    if (explicitCategory === 'healthcare') return 'hospital';
    if (explicitCategory === 'education') return 'college';
    return explicitCategory as ApplicationDomain;
  }

  return 'business';
}

export function mapApplicationDomainToWebsiteCategory(domain: ApplicationDomain): WebsiteCategory {
  switch (domain) {
    case 'hospital':
    case 'gym':
      return 'healthcare';
    case 'college':
    case 'online_learning':
    case 'library':
      return 'education';
    case 'hotel':
      return 'travel';
    case 'job_portal':
    case 'real_estate':
      return 'business';
    default:
      return domain;
  }
}

interface DomainBlueprintTemplate {
  complexity: 'website' | 'fullstack_app';
  projectPurpose: (title: string) => string;
  targetUsers: string[];
  problemsSolved: string[];
  designDirection: string;
  userRoles: Array<{ key: string; label: string; permissions: string[] }>;
  modules: Array<z.infer<typeof discoveredModuleSchema>>;
  catalogEntity: {
    name: string;
    label: string;
    fields: Array<z.infer<typeof entityFieldSchema>>;
    seedRecords: Array<Record<string, unknown>>;
  };
  submissionEntity: {
    name: string;
    label: string;
    fields: Array<z.infer<typeof entityFieldSchema>>;
    seedRecords: Array<Record<string, unknown>>;
  };
  extraEntities?: Array<{
    name: string;
    label: string;
    kind: 'catalog' | 'submission' | 'user_state';
    fields: Array<z.infer<typeof entityFieldSchema>>;
    seedRecords: Array<Record<string, unknown>>;
  }>;
  workflowStatuses: string[];
  actionButtonLabel: string;
  submissionFormHeading: string;
  palette: {
    primaryColor: string;
    accentColor: string;
    backgroundColor: string;
    surfaceColor: string;
    textColor: string;
    mode: 'dark' | 'light';
  };
  supportsCoupons?: boolean;
  demoPaymentNotice?: string;
}

const DOMAIN_TEMPLATES: Record<ApplicationDomain, DomainBlueprintTemplate> = {
  hospital: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} connects patients with medical departments and specialists, manages real-time appointment bookings, handles patient registration, and provides staff triage workflows.`,
    targetUsers: [
      'Patients & Caregivers',
      'Physicians & Specialists',
      'Hospital Front-Desk & Admin',
    ],
    problemsSolved: [
      'Self-service department & doctor discovery with transparent consultation fees',
      'Validated online appointment scheduling without phone bottlenecks',
      'Centralized staff triage queue from Pending to Confirmed and Completed',
    ],
    designDirection:
      'Clinical trust & clarity with crisp teal-blue highlights, accessible status pills, and rapid booking shortcuts.',
    userRoles: [
      {
        key: 'patient',
        label: 'Patient / Visitor',
        permissions: [
          'Browse doctors & departments',
          'Register patient inquiry',
          'Book appointments',
        ],
      },
      {
        key: 'doctor',
        label: 'Specialist / Nurse',
        permissions: ['View department schedule', 'Update consultation status'],
      },
      {
        key: 'admin',
        label: 'Hospital Admin',
        permissions: [
          'Manage doctors & departments',
          'Confirm/complete/cancel appointments',
          'Delete invalid records',
        ],
      },
    ],
    modules: [
      {
        id: 'doctor_profiles',
        name: 'Doctor Profiles & Departments',
        category: 'public',
        description: 'Searchable directory of specialists, degrees, OPD hours, and departments.',
        primaryEntity: 'doctors',
        workflows: ['Filter by department', 'Inspect credentials', 'Quick-book specialist'],
      },
      {
        id: 'appointment_booking',
        name: 'Appointment Booking Engine',
        category: 'workflow',
        description: 'Patient registration & slot submission stored directly in Firestore.',
        primaryEntity: 'appointments',
        workflows: ['Validate patient fields', 'Assign specialist', 'Generate confirmation ID'],
      },
      {
        id: 'patient_portal',
        name: 'Patient Enquiry & Triage',
        category: 'workflow',
        description: 'Tracks submitted patient enquiries and appointment statuses.',
        primaryEntity: 'appointments',
        workflows: ['View recent queue', 'Verify schedule slot'],
      },
      {
        id: 'hospital_admin',
        name: 'Clinical Admin Panel',
        category: 'admin',
        description: 'Confirm, complete, cancel, or add specialist profiles cleanly.',
        primaryEntity: 'appointments',
        workflows: ['Confirm appointment', 'Mark completed', 'Add doctor profile'],
      },
    ],
    catalogEntity: {
      name: 'doctors',
      label: 'Doctors & Departments',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'price', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'doc_1',
          title: 'Dr. Ananya Rao, MD',
          category: 'Cardiology',
          meta: 'Mon–Fri • 9 AM–2 PM',
          price: '$90 Visit',
          status: 'Available',
          description:
            'Senior interventional cardiologist specializing in preventive heart care and echocardiography.',
        },
        {
          id: 'doc_2',
          title: 'Dr. Vikram Sethi, MS',
          category: 'Orthopedics',
          meta: 'Tue–Sat • 10 AM–4 PM',
          price: '$80 Visit',
          status: 'Available',
          description:
            'Joint reconstruction, arthroscopy, and sports injury rehabilitation specialist.',
        },
        {
          id: 'doc_3',
          title: 'Dr. Meera Nair, MD',
          category: 'Pediatrics',
          meta: 'Mon–Sat • 9 AM–5 PM',
          price: '$65 Visit',
          status: 'Available',
          description:
            'Child wellness, immunization clinics, and adolescent preventive healthcare.',
        },
        {
          id: 'doc_4',
          title: 'Dr. Kabir Malhotra, DM',
          category: 'Neurology',
          meta: 'Mon, Wed, Fri • 11 AM–4 PM',
          price: '$110 Visit',
          status: 'Available',
          description:
            'Clinical neurology covering migraine management, stroke recovery, and neurodiagnostics.',
        },
      ],
    },
    submissionEntity: {
      name: 'appointments',
      label: 'Patient Appointments',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'phone', type: 'string', required: false, indexed: false },
        { name: 'itemTitle', type: 'string', required: true, indexed: true },
        { name: 'date', type: 'date', required: false, indexed: true },
        { name: 'notes', type: 'string', required: false, indexed: false },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'apt_seed_1',
          name: 'Rohan Kapoor (Sample)',
          email: 'rohan.sample@cloudnest.demo',
          itemTitle: 'Dr. Ananya Rao, MD (Cardiology)',
          date: '2026-12-20',
          status: 'Confirmed',
          notes: 'Annual cardiac wellness checkup',
        },
      ],
    },
    workflowStatuses: ['Pending', 'Confirmed', 'Completed', 'Cancelled'],
    actionButtonLabel: 'Book Specialist',
    submissionFormHeading: 'Patient Registration & Appointment Booking',
    palette: {
      primaryColor: '#0EA5E9',
      accentColor: '#10B981',
      backgroundColor: '#081018',
      surfaceColor: '#101B26',
      textColor: '#F8FAFC',
      mode: 'dark',
    },
  },

  restaurant: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} delivers an appetizing customer portal with categorized menu search, interactive shopping cart & coupon engine, online food order placement, table reservations, reviews, and kitchen admin operations.`,
    targetUsers: [
      'Diners & Takeout Customers',
      'Host & Dining Room Staff',
      'Kitchen & Restaurant Manager',
    ],
    problemsSolved: [
      'Instant searchable food menu with dietary categories and live inventory stock',
      'Connected shopping cart supporting coupons (SAVE10) and persistent order placement',
      'Unified kitchen order pipeline, table reservation queue, and menu stock manager',
    ],
    designDirection:
      'Warm culinary hospitality palette with rich contrast, appetizing cards, cart drawer, and clear booking feedback.',
    userRoles: [
      {
        key: 'customer',
        label: 'Diner / Customer',
        permissions: [
          'Browse & search menu',
          'Add to cart & apply coupons',
          'Place food order',
          'Request table reservation',
          'Read reviews',
        ],
      },
      {
        key: 'staff',
        label: 'Kitchen / Host Staff',
        permissions: ['Update order status (Preparing -> Delivered)', 'Confirm table bookings'],
      },
      {
        key: 'admin',
        label: 'Restaurant Manager',
        permissions: [
          'Add/edit menu dishes',
          'Track inventory availability',
          'Manage orders & reservations',
        ],
      },
    ],
    modules: [
      {
        id: 'menu_catalog',
        name: 'Menu, Categories & Search',
        category: 'public',
        description:
          'Live searchable dish catalog filtered by Mains, Starters, Desserts, and Drinks.',
        primaryEntity: 'menu_items',
        workflows: ['Search dishes', 'Filter category', 'Inspect price & stock'],
      },
      {
        id: 'cart_orders',
        name: 'Cart, Coupons & Order Management',
        category: 'commerce',
        description: 'Add dishes to cart, apply coupon SAVE10, and submit persisted food orders.',
        primaryEntity: 'orders',
        workflows: ['Cart calculation', 'Coupon discount', 'Order submission & status tracking'],
      },
      {
        id: 'table_reservations',
        name: 'Table Reservation Engine',
        category: 'workflow',
        description: 'Book dining tables with date, guest count, and host confirmation workflow.',
        primaryEntity: 'orders',
        workflows: ['Reserve table', 'Host confirmation'],
      },
      {
        id: 'kitchen_admin',
        name: 'Kitchen Admin & Inventory Panel',
        category: 'admin',
        description: 'Manage live incoming orders, menu prices, stock status, and special offers.',
        primaryEntity: 'orders',
        workflows: ['Mark Preparing/Ready', 'Add new menu dish'],
      },
    ],
    catalogEntity: {
      name: 'menu_items',
      label: 'Menu & Inventory',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: true, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'dish_1',
          title: 'Charred Saffron Tikka Platter',
          category: 'Starters',
          price: '$16.00',
          meta: 'Stock: 24 • Chef Special',
          status: 'Available',
          description:
            'Wood-fired heritage spiced skewers served with mint emulsion and pickled shallots.',
        },
        {
          id: 'dish_2',
          title: 'Truffle Wild Mushroom Risotto',
          category: 'Mains',
          price: '$26.00',
          meta: 'Stock: 18 • Vegetarian',
          status: 'Available',
          description:
            'Slow-simmered Carnaroli rice finished with aged parmesan and black truffle oil.',
        },
        {
          id: 'dish_3',
          title: 'Ember Roasted Herb Sea Bass',
          category: 'Mains',
          price: '$32.00',
          meta: 'Stock: 12 • Gluten-Free',
          status: 'Available',
          description: 'Crisp-skinned sea bass over fennel purée with charred lemon beurre blanc.',
        },
        {
          id: 'dish_4',
          title: 'Smoked Cardamom Crème Brûlée',
          category: 'Desserts',
          price: '$12.00',
          meta: 'Stock: 20',
          status: 'Available',
          description:
            'Silky custard infused with green cardamom beneath caramelized raw cane sugar.',
        },
      ],
    },
    submissionEntity: {
      name: 'orders',
      label: 'Orders & Table Reservations',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: false },
        { name: 'totalAmount', type: 'string', required: false, indexed: false },
        { name: 'couponCode', type: 'string', required: false, indexed: false },
        { name: 'date', type: 'date', required: false, indexed: false },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'ord_seed_1',
          name: 'Priya Menon (Sample)',
          email: 'priya.sample@cloudnest.demo',
          itemTitle: '2x Charred Saffron Tikka Platter',
          totalAmount: '$32.00',
          couponCode: 'SAVE10',
          status: 'Preparing',
          notes: 'Table reservation & starter pre-order',
        },
      ],
    },
    workflowStatuses: ['Pending', 'Preparing', 'Ready', 'Delivered'],
    actionButtonLabel: 'Add to Order Cart',
    submissionFormHeading: 'Order Checkout & Table Reservation',
    palette: {
      primaryColor: '#E5142B',
      accentColor: '#F59E0B',
      backgroundColor: '#0D0B0C',
      surfaceColor: '#171316',
      textColor: '#FFFBF7',
      mode: 'dark',
    },
    supportsCoupons: true,
    demoPaymentNotice:
      'Demo ordering mode: orders persist cleanly in CloudNest Firestore without live card charging.',
  },

  ecommerce: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} provides a complete online retail platform with searchable product categories, wishlist saving, coupon-enabled shopping cart, persisted order management, inventory tracking, and store admin controls.`,
    targetUsers: ['Shoppers & Buyers', 'Store Merchandisers', 'Store Operations Admin'],
    problemsSolved: [
      'Filterable product discovery with transparent pricing and live stock indicators',
      'Persistent cart + wishlist + coupon checkout saved to database records',
      'Admin fulfillment tracking (Pending -> Shipped -> Delivered) and catalog CRUD',
    ],
    designDirection:
      'Crisp high-conversion storefront UI with product cards, badge highlights, wishlist hearts, and slide-over cart.',
    userRoles: [
      {
        key: 'customer',
        label: 'Shopper',
        permissions: [
          'Search products',
          'Save to wishlist',
          'Manage cart & apply coupons',
          'Place orders',
        ],
      },
      {
        key: 'admin',
        label: 'Store Admin',
        permissions: ['Add new products', 'Process & ship orders', 'Update inventory levels'],
      },
    ],
    modules: [
      {
        id: 'product_catalog',
        name: 'Product Catalog & Search',
        category: 'public',
        description: 'Searchable multi-category catalog with stock counts and pricing.',
        primaryEntity: 'products',
        workflows: ['Search SKU/name', 'Category filter', 'Stock badge'],
      },
      {
        id: 'cart_wishlist',
        name: 'Shopping Cart, Wishlist & Coupons',
        category: 'commerce',
        description: 'Add to bag, bookmark wishlist items, and apply SAVE10 promo codes.',
        primaryEntity: 'orders',
        workflows: ['Toggle wishlist', 'Compute cart total', 'Submit order'],
      },
      {
        id: 'order_admin',
        name: 'Order Fulfillment & Inventory Admin',
        category: 'admin',
        description: 'Manage order lifecycle statuses and publish new store inventory.',
        primaryEntity: 'orders',
        workflows: ['Mark Shipped/Delivered', 'Add inventory item'],
      },
    ],
    catalogEntity: {
      name: 'products',
      label: 'Products & Inventory',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: true, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'prod_1',
          title: 'Apex Wireless ANC Headphones',
          category: 'Audio',
          price: '$189.00',
          meta: 'SKU-ANC01 • 19 in stock',
          status: 'In Stock',
          description: '40-hour battery spatial audio headset with machined aluminum hinges.',
        },
        {
          id: 'prod_2',
          title: 'Meridian Mechanical Keyboard',
          category: 'Workspace',
          price: '$145.00',
          meta: 'SKU-KBD02 • 14 in stock',
          status: 'In Stock',
          description: 'Hot-swappable tactile switches in CNC anodized charcoal frame.',
        },
        {
          id: 'prod_3',
          title: 'Nomad Weatherproof 22L Pack',
          category: 'Carry',
          price: '$115.00',
          meta: 'SKU-BAG03 • 31 in stock',
          status: 'In Stock',
          description: 'Ripstop ballistic nylon backpack with suspended 16-inch laptop vault.',
        },
        {
          id: 'prod_4',
          title: 'Lumen Smart Desk Light Bar',
          category: 'Workspace',
          price: '$68.00',
          meta: 'SKU-LGT04 • 27 in stock',
          status: 'In Stock',
          description: 'Zero-glare asymmetric LED monitor lamp with wireless rotary dimmer.',
        },
      ],
    },
    submissionEntity: {
      name: 'orders',
      label: 'Customer Orders',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: false },
        { name: 'totalAmount', type: 'string', required: false, indexed: false },
        { name: 'couponCode', type: 'string', required: false, indexed: false },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'ord_ecom_1',
          name: 'Samira Ali (Sample)',
          email: 'samira.sample@cloudnest.demo',
          itemTitle: '1x Meridian Mechanical Keyboard',
          totalAmount: '$145.00',
          status: 'Shipped',
          notes: 'Standard insured courier',
        },
      ],
    },
    workflowStatuses: ['Pending', 'Packed', 'Shipped', 'Delivered'],
    actionButtonLabel: 'Add to Cart',
    submissionFormHeading: 'Order Checkout (Demo Payment Interface)',
    palette: {
      primaryColor: '#E5142B',
      accentColor: '#F59E0B',
      backgroundColor: '#0B0B0E',
      surfaceColor: '#14141A',
      textColor: '#FFFFFF',
      mode: 'dark',
    },
    supportsCoupons: true,
    demoPaymentNotice:
      'Demo payment gateway: orders save cleanly to Firestore; configure Stripe/Razorpay before charging real cards.',
  },

  college: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} centralizes academic departments, degree programs, faculty profiles, student admissions & course registration, campus announcements, and registrar admin workflows.`,
    targetUsers: [
      'Prospective & Enrolled Students',
      'Faculty Advisors',
      'Admissions & Registrar Admin',
    ],
    problemsSolved: [
      'Department & program discovery with semester credits and seats tracking',
      'Validated online student admissions & course registration backed by database',
      'Admin admissions review workflow (Applied -> Admitted -> Enrolled)',
    ],
    designDirection:
      'Authoritative academic layout with crisp blue accents, department filters, faculty cards, and registrar controls.',
    userRoles: [
      {
        key: 'student',
        label: 'Student / Applicant',
        permissions: [
          'Explore departments & courses',
          'Submit admission application',
          'Register for classes',
        ],
      },
      {
        key: 'faculty',
        label: 'Faculty Advisor',
        permissions: ['Inspect department rosters', 'Review student submissions'],
      },
      {
        key: 'admin',
        label: 'Registrar Admin',
        permissions: ['Approve admissions', 'Publish new courses & departments'],
      },
    ],
    modules: [
      {
        id: 'departments_courses',
        name: 'Departments & Program Catalog',
        category: 'public',
        description:
          'Filterable academic courses by Computer Science, Engineering, and Management.',
        primaryEntity: 'programs',
        workflows: ['Department search', 'Inspect credits & seats'],
      },
      {
        id: 'admissions_portal',
        name: 'Student Admissions & Enrollment',
        category: 'workflow',
        description: 'Submit verified applications & program preferences stored in Firestore.',
        primaryEntity: 'admissions',
        workflows: ['Submit student application', 'Receive application ID'],
      },
      {
        id: 'registrar_admin',
        name: 'Registrar & Faculty Admin Panel',
        category: 'admin',
        description: 'Review student applications and update admission statuses cleanly.',
        primaryEntity: 'admissions',
        workflows: ['Approve/Enroll student', 'Add academic course'],
      },
    ],
    catalogEntity: {
      name: 'programs',
      label: 'Departments & Programs',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: false, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'prog_1',
          title: 'B.S. Computer Science & Cloud Systems',
          category: 'Engineering',
          price: '120 Credits',
          meta: 'Fall & Spring Intake • 60 Seats',
          status: 'Open',
          description:
            'Algorithms, distributed systems, cloud infrastructure, and capstone software engineering.',
        },
        {
          id: 'prog_2',
          title: 'B.Tech Artificial Intelligence & Data',
          category: 'Data Science',
          price: '124 Credits',
          meta: 'Fall Intake • 45 Seats',
          status: 'Open',
          description:
            'Statistical learning, neural architectures, ethical AI deployment, and applied labs.',
        },
        {
          id: 'prog_3',
          title: 'BBA Digital Product & Operations',
          category: 'Management',
          price: '96 Credits',
          meta: 'Rolling Intake • 50 Seats',
          status: 'Open',
          description:
            'Product analytics, operations strategy, venture finance, and agile leadership.',
        },
      ],
    },
    submissionEntity: {
      name: 'admissions',
      label: 'Student Admissions & Registrations',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: true },
        { name: 'notes', type: 'string', required: false, indexed: false },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'adm_seed_1',
          name: 'Arjun Dev (Sample)',
          email: 'arjun.sample@cloudnest.demo',
          itemTitle: 'B.S. Computer Science & Cloud Systems',
          status: 'Under Review',
          notes: 'High school STEM honors applicant',
        },
      ],
    },
    workflowStatuses: ['Applied', 'Under Review', 'Admitted', 'Enrolled'],
    actionButtonLabel: 'Apply to Program',
    submissionFormHeading: 'Student Admission & Course Registration',
    palette: {
      primaryColor: '#2563EB',
      accentColor: '#F59E0B',
      backgroundColor: '#090D16',
      surfaceColor: '#121928',
      textColor: '#F8FAFC',
      mode: 'dark',
    },
  },

  online_learning: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} delivers an interactive online learning platform with searchable courses, skill tracks, learner enrollment, progress tracking, and instructor curriculum admin.`,
    targetUsers: ['Students & Self-Paced Learners', 'Instructors & Mentors', 'Platform Admin'],
    problemsSolved: [
      'Topic-filtered course catalog with duration and difficulty badges',
      'Instant learner course enrollment stored with active progress status',
      'Instructor admin controls to publish courses and manage cohort enrollments',
    ],
    designDirection:
      'Focused LMS workspace featuring clean module cards, track badges, and distraction-free enrollment.',
    userRoles: [
      {
        key: 'learner',
        label: 'Learner',
        permissions: ['Search & filter courses', 'Enroll in courses', 'Track cohort status'],
      },
      {
        key: 'instructor',
        label: 'Instructor / Admin',
        permissions: ['Publish new courses', 'Approve & issue completion status'],
      },
    ],
    modules: [
      {
        id: 'course_catalog',
        name: 'Interactive Course Catalog',
        category: 'public',
        description: 'Searchable library of self-paced and cohort-led courses.',
        primaryEntity: 'courses',
        workflows: ['Filter by track', 'Inspect duration & level'],
      },
      {
        id: 'learner_enrollment',
        name: 'Cohort Enrollment & Progress',
        category: 'workflow',
        description:
          'Enroll learners directly into Firestore with Active/Completed status tracking.',
        primaryEntity: 'enrollments',
        workflows: ['Enroll in course', 'Track learner completion'],
      },
      {
        id: 'lms_admin',
        name: 'Instructor Studio Admin',
        category: 'admin',
        description: 'Add courses and graduate enrolled students cleanly.',
        primaryEntity: 'enrollments',
        workflows: ['Create course', 'Mark Completed'],
      },
    ],
    catalogEntity: {
      name: 'courses',
      label: 'Courses & Tracks',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: false, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'crs_1',
          title: 'Full-Stack TypeScript & Next.js',
          category: 'Web Engineering',
          price: '$49',
          meta: '18 Lessons • Intermediate',
          status: 'Published',
          description:
            'Build and deploy production SaaS web apps with App Router, Zod validation, and auth.',
        },
        {
          id: 'crs_2',
          title: 'Cloud Infrastructure & Containers',
          category: 'DevOps',
          price: '$59',
          meta: '14 Lessons • Intermediate',
          status: 'Published',
          description:
            'Master Docker, object storage architecture, reverse proxies, and zero-downtime rollbacks.',
        },
        {
          id: 'crs_3',
          title: 'UI Design Systems From Scratch',
          category: 'Design',
          price: 'Free',
          meta: '10 Lessons • Beginner',
          status: 'Published',
          description:
            'Design accessible responsive interfaces, spacing scales, and interactive components.',
        },
      ],
    },
    submissionEntity: {
      name: 'enrollments',
      label: 'Learner Enrollments',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: true },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'enr_seed_1',
          name: 'Neha Verma (Sample)',
          email: 'neha.sample@cloudnest.demo',
          itemTitle: 'Full-Stack TypeScript & Next.js',
          status: 'In Progress',
          notes: 'Module 4 completed',
        },
      ],
    },
    workflowStatuses: ['Enrolled', 'In Progress', 'Completed', 'Paused'],
    actionButtonLabel: 'Enroll in Course',
    submissionFormHeading: 'Student Course Enrollment',
    palette: {
      primaryColor: '#6366F1',
      accentColor: '#10B981',
      backgroundColor: '#0A0B14',
      surfaceColor: '#141625',
      textColor: '#F8FAFC',
      mode: 'dark',
    },
  },

  travel: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} enables travelers to browse curated destination packages, check departure schedules, submit custom trip bookings, and let travel operators confirm itineraries.`,
    targetUsers: ['Travelers & Families', 'Tour Operators & Concierge'],
    problemsSolved: [
      'Destination package discovery with transparent pricing & duration breakdowns',
      'Date-validated booking requests stored cleanly in the database',
      'Operator triage console to confirm itineraries and publish seasonal tours',
    ],
    designDirection:
      'Crisp adventure editorial aesthetic with vivid cyan-amber highlights and itinerary details.',
    userRoles: [
      {
        key: 'traveler',
        label: 'Traveler',
        permissions: ['Search destinations', 'Request trip bookings'],
      },
      {
        key: 'operator',
        label: 'Tour Operator / Admin',
        permissions: ['Publish packages', 'Confirm or reschedule bookings'],
      },
    ],
    modules: [
      {
        id: 'packages',
        name: 'Destinations & Tour Packages',
        category: 'public',
        description: 'Searchable curated itineraries with durations and per-guest rates.',
        primaryEntity: 'packages',
        workflows: ['Filter destinations', 'Select tour package'],
      },
      {
        id: 'trip_bookings',
        name: 'Itinerary Booking Workflow',
        category: 'workflow',
        description: 'Captures traveler dates, guest counts, and booking requests cleanly.',
        primaryEntity: 'bookings',
        workflows: ['Submit booking', 'Track confirmation'],
      },
      {
        id: 'operator_admin',
        name: 'Concierge & Itinerary Admin',
        category: 'admin',
        description: 'Confirm guest itineraries and publish new seasonal tours.',
        primaryEntity: 'bookings',
        workflows: ['Confirm tour', 'Add package'],
      },
    ],
    catalogEntity: {
      name: 'packages',
      label: 'Tour Packages',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: true, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'pkg_1',
          title: 'Kyoto & Hakone Heritage Rail',
          category: 'Asia',
          price: '$1,480 / guest',
          meta: '7 Days • Small Group',
          status: 'Available',
          description:
            'Guided rail journey across temples, bamboo groves, and mountain hot springs.',
        },
        {
          id: 'pkg_2',
          title: 'Amalfi Coast & Capri Sail',
          category: 'Europe',
          price: '$1,890 / guest',
          meta: '6 Days • Coastal',
          status: 'Available',
          description:
            'Cliffside village stays, private catamaran cove tour, and artisan culinary tastings.',
        },
        {
          id: 'pkg_3',
          title: 'Ladakh High-Pass Expedition',
          category: 'Adventure',
          price: '$940 / guest',
          meta: '8 Days • Guided 4x4',
          status: 'Available',
          description: 'High-altitude lakes, monastery trails, and acclimatized boutique camps.',
        },
      ],
    },
    submissionEntity: {
      name: 'bookings',
      label: 'Travel Bookings',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: true },
        { name: 'date', type: 'date', required: false, indexed: true },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [],
    },
    workflowStatuses: ['Pending', 'Confirmed', 'Ticketed', 'Cancelled'],
    actionButtonLabel: 'Select Package',
    submissionFormHeading: 'Request Trip Booking',
    palette: {
      primaryColor: '#0EA5E9',
      accentColor: '#F59E0B',
      backgroundColor: '#07121A',
      surfaceColor: '#101F2B',
      textColor: '#F8FAFC',
      mode: 'dark',
    },
  },

  job_portal: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} connects candidates with open roles through searchable job filters, interactive candidate applications, and an employer recruitment pipeline to shortlist or hire talent.`,
    targetUsers: ['Job Seekers & Candidates', 'Hiring Managers & Recruiters'],
    problemsSolved: [
      'Filterable job board by Engineering, Product, Design, and Remote/Hybrid status',
      'Direct candidate application form attaching target role & portfolio links',
      'Recruiter pipeline dashboard for posting jobs and moving candidates to Interview/Hired',
    ],
    designDirection:
      'Sharp recruiter-grade career portal with clear salary tags, location pills, and structured application pipeline.',
    userRoles: [
      {
        key: 'candidate',
        label: 'Candidate',
        permissions: ['Search open roles', 'Submit job application'],
      },
      {
        key: 'recruiter',
        label: 'Recruiter / Admin',
        permissions: ['Post new job openings', 'Shortlist & hire applicants'],
      },
    ],
    modules: [
      {
        id: 'job_board',
        name: 'Job Listings & Search',
        category: 'public',
        description:
          'Filterable open positions with salary bands, locations, and employment types.',
        primaryEntity: 'jobs',
        workflows: ['Search roles', 'Filter department', 'Apply directly'],
      },
      {
        id: 'candidate_apply',
        name: 'Candidate Application Tracker',
        category: 'workflow',
        description: 'Stores applicant resume URL, pitch notes, and role reference in Firestore.',
        primaryEntity: 'applications',
        workflows: ['Submit application', 'Track application ID'],
      },
      {
        id: 'recruiter_ats',
        name: 'Recruiter ATS Admin Panel',
        category: 'admin',
        description: 'Shortlist candidates, schedule interviews, and publish new job requisitions.',
        primaryEntity: 'applications',
        workflows: ['Move to Shortlisted/Interview', 'Post new role'],
      },
    ],
    catalogEntity: {
      name: 'jobs',
      label: 'Open Job Roles',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: false, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'job_1',
          title: 'Senior Full-Stack Engineer',
          category: 'Engineering',
          price: '$130k–$165k',
          meta: 'Remote • Full-time',
          status: 'Open',
          description:
            'Lead Next.js 14, TypeScript APIs, cloud storage architecture, and automated testing.',
        },
        {
          id: 'job_2',
          title: 'Product Designer (Design Systems)',
          category: 'Design',
          price: '$115k–$145k',
          meta: 'Hybrid • Full-time',
          status: 'Open',
          description:
            'Own responsive UI tokens, interactive prototypes, and accessibility audits.',
        },
        {
          id: 'job_3',
          title: 'Cloud Platform & DevOps Lead',
          category: 'Engineering',
          price: '$140k–$175k',
          meta: 'Remote • Full-time',
          status: 'Open',
          description: 'Architect isolated build workers, S3/MinIO pipelines, and observability.',
        },
      ],
    },
    submissionEntity: {
      name: 'applications',
      label: 'Candidate Applications',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: true },
        { name: 'notes', type: 'string', required: false, indexed: false },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'app_seed_1',
          name: 'Karan Mehta (Sample)',
          email: 'karan.sample@cloudnest.demo',
          itemTitle: 'Senior Full-Stack Engineer',
          status: 'Shortlisted',
          notes: '6 yrs TypeScript + cloud infrastructure experience',
        },
      ],
    },
    workflowStatuses: ['Submitted', 'Shortlisted', 'Interview', 'Hired'],
    actionButtonLabel: 'Apply for Role',
    submissionFormHeading: 'Submit Job Application',
    palette: {
      primaryColor: '#E5142B',
      accentColor: '#3B82F6',
      backgroundColor: '#0B0B0E',
      surfaceColor: '#13141B',
      textColor: '#FFFFFF',
      mode: 'dark',
    },
  },

  real_estate: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} showcases residential and commercial properties with price/location filtering, saved shortlists, tour scheduling, and agent property management.`,
    targetUsers: ['Buyers & Renters', 'Property Agents & Brokers'],
    problemsSolved: [
      'Property search across apartments, villas, and commercial spaces',
      'Direct property viewing & tour scheduling persisted in Firestore',
      'Broker admin panel to add listings and confirm private viewings',
    ],
    designDirection:
      'Luxury architectural gallery cards with warm gold/crimson highlights and spec tags.',
    userRoles: [
      {
        key: 'buyer',
        label: 'Buyer / Renter',
        permissions: ['Search properties', 'Save favorites', 'Schedule viewing'],
      },
      {
        key: 'agent',
        label: 'Broker / Admin',
        permissions: ['Publish listings', 'Confirm scheduled tours'],
      },
    ],
    modules: [
      {
        id: 'listings',
        name: 'Property Catalog & Filter',
        category: 'public',
        description: 'Searchable homes, villas, and commercial spaces by category & budget.',
        primaryEntity: 'properties',
        workflows: ['Filter type', 'Save property'],
      },
      {
        id: 'tour_booking',
        name: 'Viewing & Offer Enquiry',
        category: 'workflow',
        description: 'Captures preferred viewing dates and buyer contact details cleanly.',
        primaryEntity: 'viewings',
        workflows: ['Book private viewing'],
      },
      {
        id: 'broker_admin',
        name: 'Agent Listing & Tour Admin',
        category: 'admin',
        description: 'Confirm viewing appointments and publish new property listings.',
        primaryEntity: 'viewings',
        workflows: ['Confirm tour', 'Add listing'],
      },
    ],
    catalogEntity: {
      name: 'properties',
      label: 'Property Listings',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: true, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'prop_1',
          title: 'Skyline Glass Penthouse 14B',
          category: 'Luxury',
          price: '$840,000',
          meta: '3 Bed • 2,400 sq ft',
          status: 'Available',
          description:
            'Wrap-around terrace overlooking financial district with private lift access.',
        },
        {
          id: 'prop_2',
          title: 'Cedar Park Townhome',
          category: 'Residential',
          price: '$495,000',
          meta: '3 Bed • 1,850 sq ft',
          status: 'Available',
          description: 'Sunlit corner townhouse steps from parkland and transit corridor.',
        },
        {
          id: 'prop_3',
          title: 'Harbor Loft Studio Suite',
          category: 'Commercial',
          price: '$2,900 / mo',
          meta: '1,200 sq ft • Studio',
          status: 'Available',
          description:
            'Exposed brick creative workspace equipped with fiber internet and meeting bay.',
        },
      ],
    },
    submissionEntity: {
      name: 'viewings',
      label: 'Scheduled Property Viewings',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: true },
        { name: 'date', type: 'date', required: false, indexed: true },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [],
    },
    workflowStatuses: ['Requested', 'Confirmed', 'Visited', 'Closed'],
    actionButtonLabel: 'Schedule Viewing',
    submissionFormHeading: 'Request Property Viewing',
    palette: {
      primaryColor: '#D97706',
      accentColor: '#E5142B',
      backgroundColor: '#0C0B0A',
      surfaceColor: '#161412',
      textColor: '#FAF8F5',
      mode: 'dark',
    },
  },

  event: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} organizes conference sessions, ticket tiers, attendee pass registrations, and organizer check-in management.`,
    targetUsers: ['Attendees & Guests', 'Speakers & Organizers'],
    problemsSolved: [
      'Session & ticket tier exploration by track/pass type',
      'Validated online ticket & RSVP registration backed by Firestore',
      'Organizer admin console to verify passes & manage event lineup',
    ],
    designDirection:
      'High-energy conference/event showcase with stage schedules and pass selection.',
    userRoles: [
      {
        key: 'attendee',
        label: 'Attendee',
        permissions: ['Explore sessions & tickets', 'Register pass'],
      },
      {
        key: 'organizer',
        label: 'Event Organizer / Admin',
        permissions: ['Publish sessions', 'Check in / confirm passes'],
      },
    ],
    modules: [
      {
        id: 'sessions_tickets',
        name: 'Schedule & Ticket Passes',
        category: 'public',
        description: 'Browse keynote tracks, workshops, and VIP/General passes.',
        primaryEntity: 'tickets',
        workflows: ['Select pass tier', 'Filter track'],
      },
      {
        id: 'rsvp_engine',
        name: 'Attendee Pass Registration',
        category: 'workflow',
        description: 'Saves guest registrations and ticket choices to Firestore.',
        primaryEntity: 'registrations',
        workflows: ['Issue pass ID'],
      },
      {
        id: 'organizer_admin',
        name: 'Check-In & Organizer Admin',
        category: 'admin',
        description: 'Approve registrations, mark Checked In, or add workshops.',
        primaryEntity: 'registrations',
        workflows: ['Check-in attendee', 'Add session'],
      },
    ],
    catalogEntity: {
      name: 'tickets',
      label: 'Sessions & Passes',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: true, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'tkt_1',
          title: 'Full Conference Builders Pass',
          category: 'Passes',
          price: '$149',
          meta: '2 Days • All Keynotes',
          status: 'Available',
          description:
            'Access main stage talks, hands-on architecture labs, and networking lounge.',
        },
        {
          id: 'tkt_2',
          title: 'Student & Community Pass',
          category: 'Passes',
          price: '$29',
          meta: 'Limited Allocation',
          status: 'Available',
          description: 'Subsidized full-day entry for students and open-source contributors.',
        },
        {
          id: 'tkt_3',
          title: 'AI Systems Deep-Dive Workshop',
          category: 'Workshops',
          price: '$79',
          meta: 'Day 1 • 2 PM',
          status: 'Available',
          description: '3-hour practical workshop covering cloud deployments and schema safety.',
        },
      ],
    },
    submissionEntity: {
      name: 'registrations',
      label: 'Event Registrations',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: true },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [],
    },
    workflowStatuses: ['Registered', 'Confirmed', 'Checked In', 'Cancelled'],
    actionButtonLabel: 'Reserve Pass',
    submissionFormHeading: 'Event Pass Registration',
    palette: {
      primaryColor: '#E5142B',
      accentColor: '#A855F7',
      backgroundColor: '#0A090E',
      surfaceColor: '#14121C',
      textColor: '#FFFFFF',
      mode: 'dark',
    },
  },

  gym: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} powers fitness class bookings, membership tier registration, trainer spotlights, and front-desk member check-ins.`,
    targetUsers: ['Gym Members & Visitors', 'Coaches & Front Desk Admin'],
    problemsSolved: [
      'Filterable classes & membership plans with coach schedules',
      'Self-serve membership signup & trial class booking',
      'Admin desk workflow for activating memberships & class rosters',
    ],
    designDirection:
      'Bold athletic dark theme with kinetic crimson-emerald accents and structured plans.',
    userRoles: [
      {
        key: 'member',
        label: 'Member',
        permissions: ['Explore classes & plans', 'Join membership / book trial'],
      },
      {
        key: 'coach',
        label: 'Gym Manager / Admin',
        permissions: ['Activate memberships', 'Add training classes'],
      },
    ],
    modules: [
      {
        id: 'classes_plans',
        name: 'Classes & Membership Plans',
        category: 'public',
        description: 'Explore Strength, HIIT, Mobility classes and monthly passes.',
        primaryEntity: 'programs',
        workflows: ['Filter classes', 'Compare passes'],
      },
      {
        id: 'membership_signup',
        name: 'Membership & Trial Booking',
        category: 'workflow',
        description: 'Enroll new members and book class slots cleanly.',
        primaryEntity: 'memberships',
        workflows: ['Submit membership', 'Book class'],
      },
      {
        id: 'gym_admin',
        name: 'Front-Desk & Coach Admin',
        category: 'admin',
        description: 'Activate member passes and manage class schedules.',
        primaryEntity: 'memberships',
        workflows: ['Activate member', 'Add class'],
      },
    ],
    catalogEntity: {
      name: 'programs',
      label: 'Classes & Memberships',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: true, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'gym_1',
          title: 'All-Access Performance Pass',
          category: 'Memberships',
          price: '$59 / mo',
          meta: '24/7 Gym + Sauna',
          status: 'Active',
          description: 'Unlimited floor equipment, locker suites, and group conditioning.',
        },
        {
          id: 'gym_2',
          title: 'Metabolic HIIT & Conditioning',
          category: 'Classes',
          price: 'Included',
          meta: 'Mon/Wed/Fri • 7 AM',
          status: 'Open',
          description: 'Coach-led 45-minute functional circuits scaled to every fitness level.',
        },
        {
          id: 'gym_3',
          title: '1-on-1 Strength Coaching',
          category: 'Coaching',
          price: '$140 / mo',
          meta: '4 Sessions',
          status: 'Open',
          description: 'Custom barbell progression, mobility assessment, and nutrition targets.',
        },
      ],
    },
    submissionEntity: {
      name: 'memberships',
      label: 'Member Registrations',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: true },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [],
    },
    workflowStatuses: ['Pending', 'Active', 'Completed', 'Paused'],
    actionButtonLabel: 'Select Plan / Class',
    submissionFormHeading: 'Join Membership or Book Trial Class',
    palette: {
      primaryColor: '#E5142B',
      accentColor: '#10B981',
      backgroundColor: '#0A0B0D',
      surfaceColor: '#14161A',
      textColor: '#FFFFFF',
      mode: 'dark',
    },
  },

  library: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} digitizes book catalog search (title, author, ISBN, genre), live availability tracking, one-click book borrow & return workflows, member registration, and librarian circulation management.`,
    targetUsers: ['Library Members & Readers', 'Librarians & Archive Admin'],
    problemsSolved: [
      'Instant catalog search across genres with live copy availability badges',
      'Validated book borrow & return workflows tracking member due records',
      'Librarian admin panel for adding new books and processing returns',
    ],
    designDirection:
      'Warm scholarly archive look with crisp emerald availability indicators and instant borrow controls.',
    userRoles: [
      {
        key: 'member',
        label: 'Library Member',
        permissions: ['Search catalog', 'Borrow available books', 'Request member card'],
      },
      {
        key: 'librarian',
        label: 'Librarian / Admin',
        permissions: ['Add books to catalog', 'Mark borrowed books Returned'],
      },
    ],
    modules: [
      {
        id: 'book_catalog',
        name: 'Book Catalog & Search',
        category: 'public',
        description: 'Search books by title, subject, author, or ISBN with availability status.',
        primaryEntity: 'books',
        workflows: ['Search books', 'Filter subject'],
      },
      {
        id: 'circulation',
        name: 'Borrow & Return Circulation',
        category: 'workflow',
        description: 'Issue book borrow requests stored with member identity & status.',
        primaryEntity: 'borrowings',
        workflows: ['Borrow book', 'Return book'],
      },
      {
        id: 'librarian_admin',
        name: 'Librarian Desk Panel',
        category: 'admin',
        description: 'Process returns, track overdue loans, and catalog new books.',
        primaryEntity: 'borrowings',
        workflows: ['Mark Returned', 'Add book'],
      },
    ],
    catalogEntity: {
      name: 'books',
      label: 'Book Catalog',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: false, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'bk_1',
          title: 'Designing Data-Intensive Applications',
          category: 'Computing',
          price: '4 Copies Available',
          meta: 'ISBN 978-1449373320 • Shelf A4',
          status: 'Available',
          description:
            'Martin Kleppmann on reliable, scalable, and maintainable distributed systems.',
        },
        {
          id: 'bk_2',
          title: 'Clean Architecture',
          category: 'Computing',
          price: '3 Copies Available',
          meta: 'ISBN 978-0134494166 • Shelf A2',
          status: 'Available',
          description:
            'Practical principles for modular software boundaries and long-term maintainability.',
        },
        {
          id: 'bk_3',
          title: 'The Design of Everyday Things',
          category: 'Design',
          price: '5 Copies Available',
          meta: 'ISBN 978-0465050659 • Shelf C1',
          status: 'Available',
          description: 'Don Norman’s foundational guide to human-centered interaction design.',
        },
        {
          id: 'bk_4',
          title: 'Thinking in Systems',
          category: 'Science',
          price: '2 Copies Available',
          meta: 'ISBN 978-1603580557 • Shelf D3',
          status: 'Available',
          description: 'Donella Meadows on feedback loops, bottlenecks, and resilient systems.',
        },
      ],
    },
    submissionEntity: {
      name: 'borrowings',
      label: 'Book Borrow & Return Ledger',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: true },
        { name: 'date', type: 'date', required: false, indexed: false },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'brw_seed_1',
          name: 'Ananya Sen (Sample)',
          email: 'ananya.sample@cloudnest.demo',
          itemTitle: 'Designing Data-Intensive Applications',
          date: '2026-12-27',
          status: 'Borrowed',
          notes: '14-day member loan',
        },
      ],
    },
    workflowStatuses: ['Requested', 'Borrowed', 'Returned', 'Overdue'],
    actionButtonLabel: 'Borrow Book',
    submissionFormHeading: 'Borrow Book & Member Circulation',
    palette: {
      primaryColor: '#10B981',
      accentColor: '#F59E0B',
      backgroundColor: '#08110E',
      surfaceColor: '#111E19',
      textColor: '#F2FBF7',
      mode: 'dark',
    },
  },

  hotel: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} showcases luxury & boutique room suites, nightly rate transparency, check-in/out booking requests, and hospitality front-desk management.`,
    targetUsers: ['Hotel Guests', 'Concierge & Front-Desk Admin'],
    problemsSolved: [
      'Filterable room catalog with amenities and nightly rate visibility',
      'Date-validated guest reservation workflow saved in Firestore',
      'Front-desk panel to manage Check-In / Checked Out statuses and room inventory',
    ],
    designDirection:
      'Refined boutique hospitality palette with crisp room cards and date-aware booking.',
    userRoles: [
      {
        key: 'guest',
        label: 'Guest',
        permissions: ['Browse rooms & amenities', 'Request suite reservation'],
      },
      {
        key: 'concierge',
        label: 'Front Desk / Admin',
        permissions: ['Confirm / check-in guests', 'Add room categories'],
      },
    ],
    modules: [
      {
        id: 'room_suites',
        name: 'Rooms & Suites Directory',
        category: 'public',
        description: 'Filterable rooms across Standard, Deluxe, and Penthouse suites.',
        primaryEntity: 'rooms',
        workflows: ['Filter suite tier', 'Inspect nightly rate'],
      },
      {
        id: 'room_booking',
        name: 'Guest Reservation Engine',
        category: 'workflow',
        description: 'Date & suite booking submission stored directly in Firestore.',
        primaryEntity: 'reservations',
        workflows: ['Book suite', 'Receive booking code'],
      },
      {
        id: 'hotel_desk',
        name: 'Front-Desk Admin Panel',
        category: 'admin',
        description: 'Confirm reservations, handle Check-In, and add seasonal suites.',
        primaryEntity: 'reservations',
        workflows: ['Confirm / Check-In', 'Add room'],
      },
    ],
    catalogEntity: {
      name: 'rooms',
      label: 'Rooms & Suites',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: true, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'rm_1',
          title: 'Grand Skyline King Suite',
          category: 'Suites',
          price: '$260 / night',
          meta: '550 sq ft • Breakfast Included',
          status: 'Available',
          description:
            'Corner panoramic glass suite with soaking tub, workspace lounge, and espresso bar.',
        },
        {
          id: 'rm_2',
          title: 'Courtyard Deluxe Twin',
          category: 'Deluxe',
          price: '$175 / night',
          meta: '380 sq ft • Garden View',
          status: 'Available',
          description: 'Serene double-queen room overlooking private courtyard botanicals.',
        },
        {
          id: 'rm_3',
          title: 'Horizon Terrace Penthouse',
          category: 'Suites',
          price: '$420 / night',
          meta: '980 sq ft • Private Balcony',
          status: 'Available',
          description:
            'Two-room signature residence featuring private sky terrace and dedicated check-in.',
        },
      ],
    },
    submissionEntity: {
      name: 'reservations',
      label: 'Hotel Reservations',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: true },
        { name: 'date', type: 'date', required: false, indexed: true },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [],
    },
    workflowStatuses: ['Pending', 'Confirmed', 'Checked In', 'Checked Out'],
    actionButtonLabel: 'Reserve Room',
    submissionFormHeading: 'Guest Suite Reservation',
    palette: {
      primaryColor: '#F59E0B',
      accentColor: '#E5142B',
      backgroundColor: '#0C0B0E',
      surfaceColor: '#16141B',
      textColor: '#FFFDF9',
      mode: 'dark',
    },
    demoPaymentNotice:
      'Pay-at-hotel / demo reservation mode: bookings save cleanly to Firestore without charging a card online.',
  },

  portfolio: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} showcases engineering projects, technical skills, client testimonials, and verified project inquiry capture backed by Firestore.`,
    targetUsers: ['Recruiters & Hiring Leads', 'Prospective Clients', 'Portfolio Owner'],
    problemsSolved: [
      'Filterable project case studies & skills matrix',
      'Validated collaboration & hiring inquiry workflow',
      'Owner admin panel for updating featured projects and triaging inquiries',
    ],
    designDirection: 'Modern high-contrast developer showcase with sharp red/obsidian accents.',
    userRoles: [
      {
        key: 'visitor',
        label: 'Recruiter / Client',
        permissions: ['Browse case studies & skills', 'Send project inquiry'],
      },
      {
        key: 'owner',
        label: 'Portfolio Owner',
        permissions: ['Add projects', 'Review & mark inquiries Replied'],
      },
    ],
    modules: [
      {
        id: 'case_studies',
        name: 'Projects & Skills Showcase',
        category: 'public',
        description: 'Filterable engineering case studies with tech stack tags.',
        primaryEntity: 'projects_showcase',
        workflows: ['Filter stack', 'Select project'],
      },
      {
        id: 'inquiry_form',
        name: 'Client & Recruiter Inquiry',
        category: 'workflow',
        description: 'Stores hiring & freelance requests cleanly in Firestore.',
        primaryEntity: 'inquiries',
        workflows: ['Submit inquiry'],
      },
      {
        id: 'owner_crm',
        name: 'Portfolio Admin & Leads Panel',
        category: 'admin',
        description: 'Publish new portfolio items and track inquiry statuses.',
        primaryEntity: 'inquiries',
        workflows: ['Mark Replied', 'Add case study'],
      },
    ],
    catalogEntity: {
      name: 'projects_showcase',
      label: 'Case Studies & Builds',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'pf_1',
          title: 'Distributed Cloud Build Runner',
          category: 'Systems',
          meta: 'TypeScript • Docker • MinIO',
          status: 'Featured',
          description:
            'Isolated build queue orchestrator with immutable artifacts and zero-downtime rollbacks.',
        },
        {
          id: 'pf_2',
          title: 'Realtime Analytics & Telemetry UI',
          category: 'Frontend',
          meta: 'Next.js • Tailwind • SVG',
          status: 'Featured',
          description:
            'Privacy-preserving analytics dashboard processing thousands of daily page events.',
        },
        {
          id: 'pf_3',
          title: 'AI Workflow Automation Engine',
          category: 'AI / Backend',
          meta: 'Node.js • Zod • Gemini',
          status: 'Featured',
          description: 'Schema-enforced structured generation pipeline with automated validation.',
        },
      ],
    },
    submissionEntity: {
      name: 'inquiries',
      label: 'Project Inquiries',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [],
    },
    workflowStatuses: ['New', 'Reviewed', 'Replied', 'Archived'],
    actionButtonLabel: 'Inquire About Project',
    submissionFormHeading: 'Collaborate or Hire',
    palette: {
      primaryColor: '#E5142B',
      accentColor: '#F59E0B',
      backgroundColor: '#0B0B0E',
      surfaceColor: '#131319',
      textColor: '#FFFFFF',
      mode: 'dark',
    },
  },

  business: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} powers service discovery, tailored consultation requests, case highlights, and client lead pipeline management.`,
    targetUsers: ['Prospective Business Clients', 'Account Managers & Admin'],
    problemsSolved: [
      'Structured service catalog & transparent engagement scopes',
      'Database-persisted consultation & proposal requests',
      'Lead pipeline management for marking proposals Qualified or Closed',
    ],
    designDirection: 'Executive modern corporate interface with crisp metrics and lead capture.',
    userRoles: [
      {
        key: 'client',
        label: 'Client Visitor',
        permissions: ['Explore services', 'Request consultation'],
      },
      {
        key: 'admin',
        label: 'Business Admin',
        permissions: ['Manage service offerings', 'Qualify client leads'],
      },
    ],
    modules: [
      {
        id: 'services',
        name: 'Service Offerings & Capabilities',
        category: 'public',
        description: 'Filterable service packages with delivery timelines.',
        primaryEntity: 'services',
        workflows: ['Filter category', 'Request quote'],
      },
      {
        id: 'lead_capture',
        name: 'Consultation & Quote Portal',
        category: 'workflow',
        description: 'Validates and stores client proposals in Firestore.',
        primaryEntity: 'leads',
        workflows: ['Submit proposal request'],
      },
      {
        id: 'crm_admin',
        name: 'Account & Lead Pipeline Admin',
        category: 'admin',
        description: 'Qualify leads and publish new service offerings.',
        primaryEntity: 'leads',
        workflows: ['Update lead status', 'Add service'],
      },
    ],
    catalogEntity: {
      name: 'services',
      label: 'Service Offerings',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: false, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'srv_1',
          title: 'Digital Strategy & Architecture Audit',
          category: 'Advisory',
          price: 'From $2,500',
          meta: '2-Week Sprint',
          status: 'Available',
          description: 'Comprehensive systems review, roadmap design, and KPI architecture.',
        },
        {
          id: 'srv_2',
          title: 'Custom Cloud Web Platform Build',
          category: 'Engineering',
          price: 'From $6,000',
          meta: '4–6 Weeks',
          status: 'Available',
          description: 'End-to-end full-stack delivery with automated testing and CI pipelines.',
        },
        {
          id: 'srv_3',
          title: 'Managed SLA & Retainer Care',
          category: 'Operations',
          price: '$1,200 / mo',
          meta: 'Priority Support',
          status: 'Available',
          description:
            'Ongoing performance tuning, security updates, and monthly feature releases.',
        },
      ],
    },
    submissionEntity: {
      name: 'leads',
      label: 'Client Leads & Proposals',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [],
    },
    workflowStatuses: ['New', 'Qualified', 'Proposal Sent', 'Won'],
    actionButtonLabel: 'Request Quote',
    submissionFormHeading: 'Schedule Consultation & Quote',
    palette: {
      primaryColor: '#E5142B',
      accentColor: '#3B82F6',
      backgroundColor: '#0B0B0E',
      surfaceColor: '#13141B',
      textColor: '#FFFFFF',
      mode: 'dark',
    },
  },

  saas: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} delivers a modern B2B SaaS product showcase with feature comparison, transparent pricing plans, demo signup workflows, and workspace lead admin.`,
    targetUsers: ['Product Teams & Buyers', 'SaaS Founders & Sales Admin'],
    problemsSolved: [
      'Interactive feature & pricing tier comparison',
      'Database-backed workspace demo requests and onboarding signups',
      'Sales/admin panel to track demo pipeline and tier requests',
    ],
    designDirection:
      'Crisp high-tech dark SaaS aesthetic with electric gradients and clear tier tables.',
    userRoles: [
      {
        key: 'user',
        label: 'Prospective Customer',
        permissions: ['Compare plans', 'Request demo / workspace'],
      },
      {
        key: 'admin',
        label: 'SaaS Admin',
        permissions: ['Manage plans', 'Provision/approve demo requests'],
      },
    ],
    modules: [
      {
        id: 'features_pricing',
        name: 'Platform Capabilities & Pricing',
        category: 'public',
        description: 'Filterable platform modules and Starter/Pro/Enterprise plans.',
        primaryEntity: 'plans',
        workflows: ['Filter capabilities', 'Select plan'],
      },
      {
        id: 'demo_requests',
        name: 'Workspace & Demo Provisioning',
        category: 'workflow',
        description: 'Stores team onboarding requests cleanly in Firestore.',
        primaryEntity: 'signups',
        workflows: ['Request access'],
      },
      {
        id: 'saas_admin',
        name: 'Customer Onboarding Admin',
        category: 'admin',
        description: 'Approve demo signups and add feature tiers.',
        primaryEntity: 'signups',
        workflows: ['Provision account', 'Add plan'],
      },
    ],
    catalogEntity: {
      name: 'plans',
      label: 'Capabilities & Plans',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: true, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'pln_1',
          title: 'Starter Cloud Tier',
          category: 'Plans',
          price: '$0 / mo',
          meta: 'Up to 5 Projects',
          status: 'Active',
          description: 'Core workspace, automated SSL, and analytics for solo builders.',
        },
        {
          id: 'pln_2',
          title: 'Pro Team Workspace',
          category: 'Plans',
          price: '$29 / mo',
          meta: 'Unlimited Sites',
          status: 'Popular',
          description: 'Priority workers, team roles, version diffs, and audit telemetry.',
        },
        {
          id: 'pln_3',
          title: 'Enterprise Dedicated Cluster',
          category: 'Enterprise',
          price: 'Custom',
          meta: '99.99% SLA',
          status: 'Active',
          description: 'Isolated VPC workers, SAML SSO, and dedicated support channel.',
        },
      ],
    },
    submissionEntity: {
      name: 'signups',
      label: 'Workspace Demo Requests',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [],
    },
    workflowStatuses: ['Requested', 'Trial Active', 'Converted', 'Closed'],
    actionButtonLabel: 'Choose Plan',
    submissionFormHeading: 'Request Workspace Access',
    palette: {
      primaryColor: '#6366F1',
      accentColor: '#E5142B',
      backgroundColor: '#090A10',
      surfaceColor: '#12131E',
      textColor: '#F8FAFC',
      mode: 'dark',
    },
  },

  photography: {
    complexity: 'website',
    projectPurpose: (t) =>
      `${t} showcases editorial photography collections, session packages, lightbox previews, and client shoot bookings backed by Firestore.`,
    targetUsers: ['Editorial & Portrait Clients', 'Lead Photographer'],
    problemsSolved: [
      'Curated gallery & shoot packages with instant session inquiries',
      'Database-stored booking requests and client workflow tracking',
      'Studio admin controls for confirming dates and publishing packages',
    ],
    designDirection: 'Minimal editorial visual showcase keeping photography front and center.',
    userRoles: [
      {
        key: 'client',
        label: 'Client',
        permissions: ['Explore collections & packages', 'Book photo shoot'],
      },
      {
        key: 'photographer',
        label: 'Studio Admin',
        permissions: ['Confirm shoot bookings', 'Add session packages'],
      },
    ],
    modules: [
      {
        id: 'shoot_packages',
        name: 'Collections & Shoot Packages',
        category: 'public',
        description: 'Browse Wedding, Editorial, and Brand photography sessions.',
        primaryEntity: 'packages',
        workflows: ['Filter category', 'Book package'],
      },
      {
        id: 'shoot_booking',
        name: 'Session Booking Desk',
        category: 'workflow',
        description: 'Captures shoot dates, location notes, and client contact details.',
        primaryEntity: 'bookings',
        workflows: ['Submit booking'],
      },
      {
        id: 'studio_admin',
        name: 'Studio Calendar Admin',
        category: 'admin',
        description: 'Confirm shoot dates and update package pricing.',
        primaryEntity: 'bookings',
        workflows: ['Confirm shoot', 'Add package'],
      },
    ],
    catalogEntity: {
      name: 'packages',
      label: 'Photography Packages',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: true, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'ph_1',
          title: 'Editorial Portrait Session',
          category: 'Portraits',
          price: '$320',
          meta: '2 Hours • 35 Retouched',
          status: 'Available',
          description:
            'Natural light or tethered studio portraits delivered in full print resolution.',
        },
        {
          id: 'ph_2',
          title: 'Full-Day Brand Documentary',
          category: 'Commercial',
          price: '$1,150',
          meta: '8 Hours • Commercial License',
          status: 'Available',
          description: 'Architectural spaces, founder portraits, and product lifestyle imagery.',
        },
      ],
    },
    submissionEntity: {
      name: 'bookings',
      label: 'Shoot Bookings',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: false },
        { name: 'date', type: 'date', required: false, indexed: true },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [],
    },
    workflowStatuses: ['Requested', 'Confirmed', 'Delivered', 'Archived'],
    actionButtonLabel: 'Book Session',
    submissionFormHeading: 'Book a Photography Session',
    palette: {
      primaryColor: '#E5142B',
      accentColor: '#F59E0B',
      backgroundColor: '#0A0A0B',
      surfaceColor: '#141416',
      textColor: '#FAFAFA',
      mode: 'dark',
    },
  },

  personal: {
    complexity: 'website',
    projectPurpose: (t) =>
      `${t} provides a clean personal space highlighting writing, projects, newsletters/subscribers, and direct reader correspondence.`,
    targetUsers: ['Readers & Subscribers', 'Site Author'],
    problemsSolved: [
      'Organized essays, notes, and featured creations with topic filtering',
      'Direct subscriber & reader message persistence in Firestore',
      'Author panel for publishing notes and managing subscriber replies',
    ],
    designDirection: 'Calm, reader-friendly typography with structured topic filters.',
    userRoles: [
      {
        key: 'reader',
        label: 'Reader',
        permissions: ['Read posts & notes', 'Send message / subscribe'],
      },
      {
        key: 'author',
        label: 'Author / Admin',
        permissions: ['Publish posts', 'Review reader notes'],
      },
    ],
    modules: [
      {
        id: 'posts_notes',
        name: 'Articles & Digital Notes',
        category: 'public',
        description: 'Searchable essays and curated creations.',
        primaryEntity: 'posts',
        workflows: ['Filter topic', 'Read notes'],
      },
      {
        id: 'reader_contact',
        name: 'Reader Message & Newsletter',
        category: 'workflow',
        description: 'Saves reader feedback and newsletter opt-ins to Firestore.',
        primaryEntity: 'messages',
        workflows: ['Submit note'],
      },
      {
        id: 'author_admin',
        name: 'Author Publishing Panel',
        category: 'admin',
        description: 'Publish new posts and archive reader correspondence.',
        primaryEntity: 'messages',
        workflows: ['Mark Replied', 'Add post'],
      },
    ],
    catalogEntity: {
      name: 'posts',
      label: 'Articles & Notes',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'pst_1',
          title: 'Building Reliable Zero-Budget Systems',
          category: 'Engineering',
          meta: '6 min read',
          status: 'Published',
          description:
            'Architectural lessons from keeping production apps fast, safe, and free to operate.',
        },
        {
          id: 'pst_2',
          title: 'Design Notes on Readable Dark Themes',
          category: 'Design',
          meta: '4 min read',
          status: 'Published',
          description: 'Balancing contrast, spacing rhythms, and restrained accent colors.',
        },
      ],
    },
    submissionEntity: {
      name: 'messages',
      label: 'Reader Messages',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [],
    },
    workflowStatuses: ['New', 'Read', 'Replied', 'Archived'],
    actionButtonLabel: 'Reference Topic',
    submissionFormHeading: 'Write to the Author',
    palette: {
      primaryColor: '#E5142B',
      accentColor: '#10B981',
      backgroundColor: '#0B0B0E',
      surfaceColor: '#13141A',
      textColor: '#FFFFFF',
      mode: 'dark',
    },
  },

  general: {
    complexity: 'fullstack_app',
    projectPurpose: (t) =>
      `${t} delivers a tailored multi-module web application with searchable catalog records, interactive request submissions, and real-time admin operations backed by Firestore.`,
    targetUsers: ['End Users & Visitors', 'Operations & Admin Staff'],
    problemsSolved: [
      'Searchable & filterable catalog of items, plans, or services',
      'Database-backed user request submission and status tracking',
      'Connected Admin Panel for item creation and workflow updates',
    ],
    designDirection: 'Clean modern web layout with bold accents and intuitive navigation.',
    userRoles: [
      { key: 'user', label: 'End User', permissions: ['Search & filter items', 'Submit request'] },
      {
        key: 'admin',
        label: 'Administrator',
        permissions: ['Create items', 'Update request statuses'],
      },
    ],
    modules: [
      {
        id: 'catalog_hub',
        name: 'Interactive Catalog & Search',
        category: 'public',
        description: 'Searchable multi-category directory powered by live Firestore records.',
        primaryEntity: 'items',
        workflows: ['Search & filter', 'Select item'],
      },
      {
        id: 'request_portal',
        name: 'User Request Workflow',
        category: 'workflow',
        description: 'Validates and stores user requests with confirmation IDs.',
        primaryEntity: 'requests',
        workflows: ['Submit request'],
      },
      {
        id: 'admin_desk',
        name: 'Operations Admin Panel',
        category: 'admin',
        description: 'Review incoming requests and add new catalog entries.',
        primaryEntity: 'requests',
        workflows: ['Approve request', 'Create item'],
      },
    ],
    catalogEntity: {
      name: 'items',
      label: 'Catalog Items',
      fields: [
        { name: 'title', type: 'string', required: true, indexed: true },
        { name: 'category', type: 'string', required: true, indexed: true },
        { name: 'price', type: 'string', required: false, indexed: false },
        { name: 'meta', type: 'string', required: false, indexed: false },
        { name: 'description', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'string', required: true, indexed: true },
      ],
      seedRecords: [
        {
          id: 'itm_1',
          title: 'Core Offering — Standard Tier',
          category: 'Featured',
          price: '$49',
          meta: 'Instant Access',
          status: 'Active',
          description: 'Essential features configured cleanly for immediate day-to-day workflows.',
        },
        {
          id: 'itm_2',
          title: 'Pro Workflow Suite',
          category: 'Featured',
          price: '$99',
          meta: 'Recommended',
          status: 'Active',
          description: 'Expanded automation, analytics reporting, and priority support.',
        },
      ],
    },
    submissionEntity: {
      name: 'requests',
      label: 'Submitted Requests',
      fields: [
        { name: 'name', type: 'string', required: true, indexed: false },
        { name: 'email', type: 'email', required: true, indexed: true },
        { name: 'itemTitle', type: 'string', required: true, indexed: false },
        { name: 'status', type: 'enum', required: true, indexed: true },
      ],
      seedRecords: [],
    },
    workflowStatuses: ['Pending', 'In Progress', 'Completed', 'Archived'],
    actionButtonLabel: 'Select Option',
    submissionFormHeading: 'Submit Request',
    palette: {
      primaryColor: '#E5142B',
      accentColor: '#F59E0B',
      backgroundColor: '#0B0B0E',
      surfaceColor: '#131318',
      textColor: '#FFFFFF',
      mode: 'dark',
    },
  },
};

export function buildApplicationArchitectureFromTitle(params: {
  projectTitle: string;
  projectIdPlaceholder?: string;
  slugPlaceholder?: string;
  optionalPrompt?: string;
  explicitCategory?: 'auto' | WebsiteCategory;
  preferredPrimaryColor?: string;
  preferredMode?: 'auto' | 'dark' | 'light';
}): ApplicationArchitecture {
  const cleanTitle = params.projectTitle.trim() || 'CloudNest Application';
  const slug = params.slugPlaceholder?.trim() || 'app-slug';
  const domain = inferApplicationDomainFromTitle(
    cleanTitle,
    params.optionalPrompt ?? '',
    params.explicitCategory,
  );
  const template = DOMAIN_TEMPLATES[domain];
  const mappedCategory = mapApplicationDomainToWebsiteCategory(domain);
  const mode =
    params.preferredMode && params.preferredMode !== 'auto'
      ? params.preferredMode
      : template.palette.mode;
  const primaryColor = params.preferredPrimaryColor ?? template.palette.primaryColor;
  const themePalette =
    mode === 'light'
      ? {
          primaryColor,
          accentColor: template.palette.accentColor,
          backgroundColor: '#F8FAFC',
          surfaceColor: '#FFFFFF',
          textColor: '#0F172A',
          mode: 'light' as const,
        }
      : {
          ...template.palette,
          primaryColor,
          mode: 'dark' as const,
        };

  const catalogEntity = template.catalogEntity;
  const submissionEntity = template.submissionEntity;

  const databaseSchema: ApplicationArchitecture['databaseSchema'] = [
    {
      name: catalogEntity.name,
      label: catalogEntity.label,
      collectionPath: `app_runtime/{projectId}/entities/${catalogEntity.name}/records`,
      kind: 'catalog',
      fields: catalogEntity.fields,
      seedRecords: catalogEntity.seedRecords,
    },
    {
      name: submissionEntity.name,
      label: submissionEntity.label,
      collectionPath: `app_runtime/{projectId}/entities/${submissionEntity.name}/records`,
      kind: 'submission',
      fields: submissionEntity.fields,
      seedRecords: submissionEntity.seedRecords,
    },
  ];

  const apiEndpoints: ApplicationArchitecture['apiEndpoints'] = [
    {
      method: 'GET',
      path: `/api/app-runtime/${slug}/${catalogEntity.name}`,
      auth: 'public_read',
      description: `List & search ${catalogEntity.label.toLowerCase()} stored in Firestore.`,
    },
    {
      method: 'POST',
      path: `/api/app-runtime/${slug}/${catalogEntity.name}`,
      auth: 'admin_or_workspace_demo',
      description: `Create new ${catalogEntity.label.toLowerCase()} record from Admin Panel.`,
    },
    {
      method: 'GET',
      path: `/api/app-runtime/${slug}/${submissionEntity.name}`,
      auth: 'admin_or_workspace_demo',
      description: `List ${submissionEntity.label.toLowerCase()} for staff/admin triage.`,
    },
    {
      method: 'POST',
      path: `/api/app-runtime/${slug}/${submissionEntity.name}`,
      auth: 'public_submit',
      description: `Submit validated ${submissionEntity.label.toLowerCase()} record to database.`,
    },
    {
      method: 'PATCH',
      path: `/api/app-runtime/${slug}/${submissionEntity.name}/{recordId}`,
      auth: 'admin_or_workspace_demo',
      description: `Transition workflow status (${template.workflowStatuses.join(' -> ')}).`,
    },
    {
      method: 'DELETE',
      path: `/api/app-runtime/${slug}/${submissionEntity.name}/{recordId}`,
      auth: 'admin_or_workspace_demo',
      description: `Delete archived or invalid record cleanly.`,
    },
    {
      method: 'POST',
      path: '/api/forms/submit',
      auth: 'public_submit',
      description: 'Anti-spam protected general contact/enquiry submission handler.',
    },
  ];

  const integrations: ApplicationArchitecture['availableIntegrations'] = [
    {
      name: 'CloudNest Firestore App Runtime',
      status: 'live',
      details: `Connected CRUD persistence under app_runtime/{projectId}/entities/* for ${catalogEntity.name} and ${submissionEntity.name}.`,
    },
    {
      name: 'CloudNest Forms & Leads Inbox',
      status: 'live',
      details:
        'HMAC-signed anti-spam contact & inquiry storage inside the CloudNest project dashboard.',
    },
  ];

  if (template.demoPaymentNotice) {
    integrations.push({
      name: 'Online Payment Gateway',
      status: 'demo_mode',
      details: template.demoPaymentNotice,
    });
  }

  return applicationArchitectureSchema.parse({
    version: 1,
    projectTitle: cleanTitle,
    domain,
    mappedCategory,
    complexity: template.complexity,
    understanding: {
      projectPurpose: template.projectPurpose(cleanTitle),
      targetUsers: template.targetUsers,
      problemsSolved: template.problemsSolved,
      designDirection: template.designDirection,
    },
    userRoles: template.userRoles,
    modules: template.modules,
    databaseSchema,
    apiEndpoints,
    pages: [
      {
        id: 'page_home',
        name: 'Home',
        path: '/',
        purpose: `${cleanTitle} overview, interactive ${catalogEntity.label.toLowerCase()}, workflows & direct actions.`,
        modules: template.modules.map((m) => m.name),
      },
      {
        id: 'page_portal',
        name: catalogEntity.label.split(' ')[0] || 'Catalog',
        path: '/portal',
        purpose: `Dedicated searchable ${catalogEntity.label.toLowerCase()} & user submission workspace.`,
        modules: [template.modules[0]!.name, template.modules[1]!.name],
      },
      {
        id: 'page_admin',
        name: 'Admin Console',
        path: '/admin',
        purpose: `Role-aware staff & admin management dashboard for ${submissionEntity.label.toLowerCase()} and ${catalogEntity.label.toLowerCase()}.`,
        modules: [template.modules[template.modules.length - 1]!.name],
      },
    ],
    uiComponents: [
      'Responsive Navigation Bar & Role Switcher',
      'Hero Banner with Primary Action CTA',
      `Live Search & Category Filter Bar (${catalogEntity.label})`,
      'Interactive Module Grid & Action Cards',
      ...(template.supportsCoupons ? ['Slide-Over Cart Drawer & SAVE10 Coupon Engine'] : []),
      `${template.submissionFormHeading} Form`,
      `Connected Admin Management Table (${submissionEntity.label})`,
      'Responsive Mobile Menu & Modal Feedback',
    ],
    validationRules: [
      'Required fields & RFC-compliant email validation before API submission',
      'Path traversal & XSS HTML escaping on all rendered user/DB content',
      'Payload size limits & allowed workflow status transitions enforced server-side',
      ...(template.supportsCoupons
        ? ['Server-side discount verification for promo codes (e.g. SAVE10)']
        : []),
    ],
    securityRequirements: [
      'Generated client JS executes only inside isolated static pages — zero untrusted server eval()',
      'Project-scoped Firestore runtime namespace (app_runtime/{projectId}) deleted recursively on project removal',
      'Anti-spam signed tokens & rate limits on public submission endpoints',
      'Role-aware Admin Panel clearly separated from visitor browsing workflows',
    ],
    frontendArchitecture: `Multi-page responsive HTML5/CSS3/Vanilla JS bundle compiled cleanly from validated CloudNest BuilderDocument with live fetch('/api/app-runtime/${slug}/...') state synchronization.`,
    backendArchitecture: `Next.js App Router dynamic runtime handlers backed by Firebase Firestore subcollections (app_runtime/{projectId}/entities/{entity}/records) with Zod validation & project ownership isolation.`,
    availableIntegrations: integrations,
    primaryCatalogEntity: catalogEntity.name,
    primarySubmissionEntity: submissionEntity.name,
    workflowStatuses: template.workflowStatuses,
    actionButtonLabel: template.actionButtonLabel,
    submissionFormHeading: template.submissionFormHeading,
    themePalette,
  });
}
