import type { BuilderBlock, BuilderDocument } from '@/lib/builder/types';
import {
  websiteBlueprintSchema,
  type AiSiteGenerationOptions,
  type WebsiteBlueprint,
  type WebsiteCategory,
} from './website-blueprint';
import type { GeneratedSiteSpec } from './site-generator';

export const EXTENDED_CURATED_IMAGES: Record<
  Exclude<WebsiteCategory, 'restaurant' | 'portfolio' | 'saas' | 'agency' | 'wellness' | 'general'>,
  { hero: string; story: string; leader: string; gallery: string[] }
> = {
  ecommerce: {
    hero: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1556742049-0cfed4f6a45d?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1572635196237-14b3f281503f?auto=format&fit=crop&w=900&q=80',
    ],
  },
  education: {
    hero: 'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1523050854058-8df90110c9f1?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1513258496099-48168024aec0?auto=format&fit=crop&w=900&q=80',
    ],
  },
  healthcare: {
    hero: 'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1559839734-2b71ea197ec2?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1579684385127-1ef15d508118?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1581595220892-b0739db3ba8c?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1576091160550-2173dba999ef?auto=format&fit=crop&w=900&q=80',
    ],
  },
  travel: {
    hero: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1476514525535-07fb3b4ae5f1?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1501785888041-af3ef285b470?auto=format&fit=crop&w=900&q=80',
    ],
  },
  business: {
    hero: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1560250097-0b93528c311a?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1556761175-5973dc0f32e7?auto=format&fit=crop&w=900&q=80',
    ],
  },
  event: {
    hero: 'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1475721027785-f74eccf877e2?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1540575467063-178a50c2df87?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1505373877841-8d25f7d46678?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1492684223066-81342ee5ff30?auto=format&fit=crop&w=900&q=80',
    ],
  },
  photography: {
    hero: 'https://images.unsplash.com/photo-1452587925148-ce544e77e70d?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1554048612-b6a482bc67e5?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1452587925148-ce544e77e70d?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1516035069371-29a1b244cc32?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1500530855697-b586d89ba3ee?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1472214103451-9374bd1c798e?auto=format&fit=crop&w=900&q=80',
    ],
  },
  personal: {
    hero: 'https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&w=1200&q=80',
    story:
      'https://images.unsplash.com/photo-1515378791036-0648a3ef77b2?auto=format&fit=crop&w=1000&q=80',
    leader:
      'https://images.unsplash.com/photo-1507208773393-40d9fc670acf?auto=format&fit=crop&w=1000&q=80',
    gallery: [
      'https://images.unsplash.com/photo-1499750310107-5fef28a66643?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1515378791036-0648a3ef77b2?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1488190211105-8b0e65b80b4e?auto=format&fit=crop&w=900&q=80',
      'https://images.unsplash.com/photo-1501504905252-473c47e087f8?auto=format&fit=crop&w=900&q=80',
    ],
  },
};

export function buildExtendedCategorySpec(
  domain:
    | 'ecommerce'
    | 'education'
    | 'healthcare'
    | 'travel'
    | 'business'
    | 'event'
    | 'photography'
    | 'personal',
  cleanName: string,
  promptText: string,
  sampleEmail: string,
): GeneratedSiteSpec {
  const summary = promptText.slice(0, 180);
  if (domain === 'ecommerce') {
    return {
      domain: 'ecommerce',
      formMode: 'contact',
      theme: {
        primaryColor: '#E5142B',
        accentColor: '#F43F5E',
        backgroundColor: '#0B0B0E',
        surfaceColor: '#141419',
        textColor: '#F8FAFC',
        fontFamily: 'plus-jakarta',
        mode: 'dark',
      },
      seoTitle: `${cleanName} — Curated Online Storefront`,
      seoDescription:
        summary || `${cleanName} curated products, collection filters, and demo order bag.`,
      brandName: cleanName,
      brandTagline:
        'Thoughtfully sourced essentials with interactive category browsing and order enquiries.',
      hero: {
        eyebrow: 'Curated Storefront • Sample Demo Catalog',
        headline: `${cleanName}: Objects Made to Last.`,
        subtext:
          summary ||
          'Browse signature collections, filter by category, build your demo shopping bag, and send an order enquiry directly to the store owner.',
        primaryCtaLabel: 'Shop Collection',
        secondaryCtaLabel: 'Order Enquiry',
      },
      story: {
        eyebrow: 'Brand Ethos',
        heading: 'Small-Batch Quality & Honest Materials',
        body: `${cleanName} pairs tactile everyday design with transparent sourcing. Every collection piece is inspected for durability before reaching your doorstep.`,
        highlights: [
          { label: 'Catalog Mode', value: 'Demo storefront (no live card billing)' },
          { label: 'Fulfillment', value: 'Direct enquiry & custom order quotes (Sample)' },
          { label: 'Warranty', value: '2-year craftsmanship promise (Sample)' },
        ],
      },
      leader: {
        eyebrow: 'Collection Standards',
        heading: 'Designed Around Daily Rituals',
        body: 'From studio prototyping to final packaging, our merchandising team curates timeless essentials across home, workspace, and carry categories.',
        highlights: [
          {
            title: 'Tested Materials',
            badge: 'Quality',
            description: 'Durable anodized alloys, linen weaves, and recycled glass accents.',
          },
          {
            title: 'Interactive Demo Bag',
            badge: 'Order Enquiry',
            description: 'Add multiple products to your bag and submit one unified enquiry.',
          },
        ],
      },
      catalog: {
        navLabel: 'Products',
        eyebrow: 'Product Catalog',
        heading: 'Featured Products',
        subheading: 'Filter by category and add items to your demo shopping bag below.',
        items: [
          {
            title: 'Meridian Desk Lamp',
            category: 'Workspace',
            price: '$128',
            badge: 'Bestseller',
            description: 'Matte anodized aluminum lamp with stepless warm dimmer.',
          },
          {
            title: 'Slate Everyday Tote',
            category: 'Carry',
            price: '$94',
            badge: 'New',
            description: 'Water-resistant waxed canvas bag sized for 16-inch laptops.',
          },
          {
            title: 'Ceramic Pour-Over Kit',
            category: 'Home',
            price: '$64',
            description: 'Hand-glazed stoneware dripper and matching tasting carafe.',
          },
          {
            title: 'Acoustic Felt Desk Mat',
            category: 'Workspace',
            price: '$42',
            description: 'Cushioned merino blend pad reducing keyboard resonance.',
          },
          {
            title: 'Minimalist Chrono Watch',
            category: 'Accessories',
            price: '$210',
            badge: 'Limited',
            description: 'Sapphire crystal timepiece with vegetable-tanned leather strap.',
          },
          {
            title: 'Insulated Travel Flask',
            category: 'Carry',
            price: '$38',
            description: 'Double-wall stainless bottle keeping beverages cold for 24 hours.',
          },
        ],
      },
      specials: {
        navLabel: 'Collections',
        eyebrow: 'Bundles',
        heading: 'Curated Gift & Starter Sets',
        body: 'Combine customer favorites in ready-to-ship bundle boxes.',
        cards: [
          {
            title: 'Remote Creator Kit',
            badge: 'Save 15% (Demo)',
            meta: '$155',
            description: 'Desk lamp + acoustic mat bundled for quiet focus setups.',
          },
          {
            title: 'Weekend Commuter Duo',
            badge: 'Popular',
            meta: '$118',
            description: 'Everyday tote paired with insulated stainless travel flask.',
          },
          {
            title: 'Morning Ritual Box',
            badge: 'Gift Ready',
            meta: '$82',
            description: 'Ceramic pour-over kit with two sample stoneware cups.',
          },
        ],
      },
      experience: {
        eyebrow: 'Shopping Info',
        heading: 'Seamless Customer Experience',
        body: 'Built as a static demo storefront hosted on CloudNest with verified enquiry capture.',
        cards: [
          {
            title: 'Demo Bag Checkout',
            meta: 'No Payment Taken',
            description: 'Prepare item lists interactively and log an order enquiry safely.',
          },
          {
            title: 'Dispatch & Returns',
            meta: 'Sample Policy',
            description: 'Sample 2–4 business day dispatch and 30-day exchange guarantee.',
          },
          {
            title: 'Wholesale Orders',
            meta: 'Custom Quotes',
            description: 'Submit volume quantities through the storefront enquiry form.',
          },
        ],
      },
      galleryHeading: 'Lookbook Gallery',
      galleryCaptions: [
        'Workspace Edition',
        'Signature Carry Line',
        'Stoneware Craft',
        'Packaging Detail',
      ],
      testimonialsHeading: 'Shopper Reviews (Sample Placeholders)',
      testimonials: [
        {
          quote:
            'Clean product presentation and super easy category filtering across desktop and phone.',
          author: 'Sample Shopper A',
          role: 'Workspace Kit Owner',
        },
        {
          quote:
            'Placeholder review — replace with verified buyer feedback after storefront launch.',
          author: 'Sample Shopper B',
          role: 'Verified Buyer (Sample)',
        },
      ],
      hours: {
        eyebrow: 'Support Hours',
        heading: 'Store & Dispatch Hours (Sample)',
        body: 'Sample customer support schedule.',
        rows: [
          { label: 'Order Support', value: 'Mon – Fri · 9:00 AM – 6:00 PM (Sample)' },
          { label: 'Studio Dispatch', value: 'Tue – Sat · 10:00 AM – 4:00 PM (Sample)' },
          {
            label: 'Checkout Note',
            value: 'Demo cart logs order enquiries; no live payment charged',
          },
        ],
      },
      location: {
        eyebrow: 'Showroom & Email',
        heading: 'Contact Our Storefront (Sample)',
        body: 'Replace placeholder contact metadata before opening live checkout.',
        rows: [
          { label: 'Showroom (Sample)', value: '108 Market Arcade, Design Quarter (Sample)' },
          { label: 'Support Email', value: sampleEmail },
          { label: 'Phone (Sample)', value: '+1 (555) 010-2040 (Sample placeholder)' },
        ],
      },
      form: {
        navLabel: 'Order Enquiry',
        heading: 'Order & Wholesale Enquiry',
        subtext:
          'Send your demo shopping bag summary or custom product questions directly to our inbox.',
        buttonLabel: 'Submit Enquiry',
      },
    };
  }

  if (domain === 'education') {
    return {
      domain: 'education',
      formMode: 'contact',
      theme: {
        primaryColor: '#2563EB',
        accentColor: '#E5142B',
        backgroundColor: '#0A0D14',
        surfaceColor: '#121826',
        textColor: '#F8FAFC',
        fontFamily: 'plus-jakarta',
        mode: 'dark',
      },
      seoTitle: `${cleanName} — Courses, Faculty & Admissions`,
      seoDescription:
        summary ||
        `${cleanName}: accredited programs, experienced faculty, campus events, and admissions enquiry.`,
      brandName: cleanName,
      brandTagline: 'Modern academic programs, mentor-led cohorts, and hands-on learning pathways.',
      hero: {
        eyebrow: 'Academic Excellence & Mentorship',
        headline: `Shape Your Future at ${cleanName}.`,
        subtext:
          summary ||
          'Explore structured courses, academic departments, distinguished faculty mentors, upcoming seminars, and admissions guidance.',
        primaryCtaLabel: 'Request Prospectus',
        secondaryCtaLabel: 'Browse Courses',
      },
      story: {
        eyebrow: 'Mission & Campus',
        heading: 'Practical Learning Meets Research Depth',
        body: `${cleanName} connects foundational theory with project-based labs so learners graduate ready for industry and research challenges.`,
        highlights: [
          { label: 'Departments', value: 'Computing, Design, Business & Sciences' },
          { label: 'Class Format', value: 'Live cohorts, labs & advisor office hours (Sample)' },
          { label: 'Admissions', value: 'Rolling cohort review via enquiry form' },
        ],
      },
      leader: {
        eyebrow: 'Faculty Highlights',
        heading: 'Learn From Dedicated Educators',
        body: 'Academic leads and industry practitioners guide every syllabus and capstone project.',
        highlights: [
          {
            title: 'Dr. Sample Faculty A',
            subtitle: 'Dean of Applied Computing',
            badge: '12+ yrs Teaching (Sample)',
            description:
              'Focuses on distributed systems, software engineering, and student research.',
          },
          {
            title: 'Prof. Sample Faculty B',
            subtitle: 'Chair of Product & Data Design',
            badge: 'Capstone Lead',
            description:
              'Mentors interdisciplinary studio teams from brief to published portfolio.',
          },
        ],
      },
      catalog: {
        navLabel: 'Courses',
        eyebrow: 'Course Catalog',
        heading: 'Departments & Courses',
        subheading: 'Filter programs by academic department.',
        items: [
          {
            title: 'Full-Stack Web Engineering',
            category: 'Engineering',
            price: '12 Weeks',
            badge: 'Popular',
            description:
              'Modern frontend architecture, API design, databases, and automated testing.',
          },
          {
            title: 'Cloud Systems & DevOps',
            category: 'Engineering',
            price: '10 Weeks',
            description:
              'Containers, CI/CD pipelines, object storage, and observability fundamentals.',
          },
          {
            title: 'Applied Machine Learning',
            category: 'Data Science',
            price: '14 Weeks',
            badge: 'Honors',
            description: 'Supervised modeling, evaluation metrics, and ethical AI deployment.',
          },
          {
            title: 'Product UX & Design Systems',
            category: 'Design',
            price: '8 Weeks',
            description: 'Accessibility, typography, design tokens, and interactive prototyping.',
          },
          {
            title: 'Business Analytics & Strategy',
            category: 'Business',
            price: '8 Weeks',
            description: 'KPI modeling, SQL reporting, and executive storytelling.',
          },
          {
            title: 'Cybersecurity Foundations',
            category: 'Engineering',
            price: '10 Weeks',
            description: 'Threat modeling, OWASP defense, authentication, and incident triage.',
          },
        ],
      },
      specials: {
        navLabel: 'Events',
        eyebrow: 'Academic Calendar',
        heading: 'Upcoming Events & Workshops',
        body: 'Open houses, demo days, and guest lectures (sample schedule).',
        cards: [
          {
            title: 'Spring Admissions Open House',
            meta: 'Sample Date',
            badge: 'Free RSVP',
            description: 'Meet faculty advisors and tour live student capstone labs.',
          },
          {
            title: 'Cloud Architecture Workshop',
            meta: 'Saturday 10 AM',
            description: 'Hands-on session building and deploying static apps cleanly.',
          },
          {
            title: 'Annual Student Demo Day',
            meta: 'End of Term',
            description: 'Graduating learners present real software projects to mentors.',
          },
        ],
      },
      experience: {
        eyebrow: 'Student Support',
        heading: 'Built for Every Learner',
        body: 'Small cohort ratios, library access, and career readiness coaching.',
        cards: [
          {
            title: 'Project-Based Labs',
            meta: 'Weekly',
            description: 'Every course concludes with a verified portfolio artifact.',
          },
          {
            title: 'Peer & Mentor Reviews',
            meta: '1-on-1',
            description: 'Constructive code and design feedback from teaching fellows.',
          },
          {
            title: 'Career Preparation',
            meta: 'Included',
            description: 'Resume workshops, mock technical interviews, and demo feedback.',
          },
        ],
      },
      galleryHeading: 'Campus & Labs Gallery',
      galleryCaptions: [
        'Collaborative Lecture Hall',
        'Engineering Capstone Lab',
        'Design Critique Studio',
        'Graduation Showcase',
      ],
      testimonialsHeading: 'Student Perspectives (Sample Placeholders)',
      testimonials: [
        {
          quote: 'Hands-on labs and clear faculty office hours made complex topics click quickly.',
          author: 'Sample Student A',
          role: 'Engineering Cohort (Sample)',
        },
        {
          quote: 'Placeholder testimonial — replace with verified alumni quotes before launch.',
          author: 'Sample Student B',
          role: 'Design Graduate (Sample)',
        },
      ],
      hours: {
        eyebrow: 'Admissions Office',
        heading: 'Academic & Counseling Hours (Sample)',
        body: 'Placeholder hours until verified campus schedule is entered.',
        rows: [
          { label: 'Admissions Desk', value: 'Mon – Fri · 9:00 AM – 5:30 PM (Sample)' },
          { label: 'Evening Advising', value: 'Thu · 6:00 PM – 8:00 PM (Sample)' },
          { label: 'Weekend Labs', value: 'Sat · 10:00 AM – 4:00 PM (Sample)' },
        ],
      },
      location: {
        eyebrow: 'Campus Contact',
        heading: 'Visit or Write Admissions (Sample)',
        body: 'Sample campus details.',
        rows: [
          { label: 'Campus (Sample)', value: '45 Knowledge Way, University District (Sample)' },
          { label: 'Admissions Email', value: sampleEmail },
          { label: 'Phone (Sample)', value: '+1 (555) 014-8820 (Sample placeholder)' },
        ],
      },
      form: {
        navLabel: 'Admissions',
        heading: 'Admissions & Course Enquiry',
        subtext: 'Ask about syllabus prerequisites, cohort dates, or scholarship guidance.',
        buttonLabel: 'Request Information',
      },
    };
  }

  if (domain === 'healthcare') {
    return {
      domain: 'healthcare',
      formMode: 'reservation',
      theme: {
        primaryColor: '#0EA5E9',
        accentColor: '#10B981',
        backgroundColor: '#091118',
        surfaceColor: '#101C26',
        textColor: '#F8FAFC',
        fontFamily: 'plus-jakarta',
        mode: 'dark',
      },
      seoTitle: `${cleanName} — Departments, Specialists & Appointments`,
      seoDescription:
        summary ||
        `${cleanName}: clinical departments, specialist doctors, patient services, and appointment request portal.`,
      brandName: cleanName,
      brandTagline:
        'Compassionate outpatient care, clear department guidance, and streamlined appointment requests.',
      hero: {
        eyebrow: 'Patient-First Healthcare Information',
        headline: `Trusted Care & Clinical Excellence at ${cleanName}.`,
        subtext:
          summary ||
          'Browse medical departments, meet specialist physicians, check visiting hours, and submit a non-emergency appointment request for coordinator review.',
        primaryCtaLabel: 'Request Appointment',
        secondaryCtaLabel: 'View Departments',
      },
      story: {
        eyebrow: 'Care Philosophy',
        heading: 'Evidence-Based Medicine With Human Warmth',
        body: `${cleanName} brings diagnostics, primary care, and specialist consultations together under clear clinical coordination.`,
        highlights: [
          {
            label: 'Demo Booking Notice',
            value: 'Requests are logged for staff callback — not medical emergencies',
          },
          { label: 'Departments', value: 'Primary Care, Cardiology, Pediatrics, Diagnostics' },
          { label: 'Patient Portal', value: 'Plain-language department and visit guidance' },
        ],
      },
      leader: {
        eyebrow: 'Medical Team (Sample)',
        heading: 'Specialist Physicians',
        body: 'Sample clinician profiles — replace with verified practitioner credentials before clinical launch.',
        highlights: [
          {
            title: 'Dr. Sample Clinician A, MD',
            subtitle: 'Internal & Preventive Medicine',
            badge: 'Primary Care (Sample)',
            description:
              'Focuses on preventive checkups, chronic care coordination, and family wellness.',
          },
          {
            title: 'Dr. Sample Clinician B, MD',
            subtitle: 'Cardiology & Diagnostics',
            badge: 'Specialist (Sample)',
            description: 'Leads non-invasive cardiac screening and patient lifestyle guidance.',
          },
        ],
      },
      catalog: {
        navLabel: 'Services',
        eyebrow: 'Clinical Directory',
        heading: 'Departments & Services',
        subheading: 'Filter available outpatient departments and diagnostic services.',
        items: [
          {
            title: 'General & Family Medicine',
            category: 'Primary Care',
            badge: 'Same-Week',
            description: 'Routine wellness exams, immunizations, and acute outpatient visits.',
          },
          {
            title: 'Preventive Cardiology',
            category: 'Cardiology',
            description: 'ECG evaluations, blood pressure management, and cardiac risk reviews.',
          },
          {
            title: 'Pediatric Wellness Clinic',
            category: 'Pediatrics',
            description: 'Child development checkups, school physicals, and nutrition guidance.',
          },
          {
            title: 'Digital Diagnostic Lab',
            category: 'Diagnostics',
            description: 'Blood panels, lipid profiles, and ultrasound imaging coordination.',
          },
          {
            title: 'Orthopedic Rehabilitation',
            category: 'Specialty',
            description: 'Joint mobility assessments and guided physical therapy plans.',
          },
          {
            title: 'Telehealth Follow-Ups',
            category: 'Primary Care',
            badge: 'Remote',
            description: 'Scheduled video check-ins for test reviews and ongoing care.',
          },
        ],
      },
      specials: {
        navLabel: 'Checkups',
        eyebrow: 'Health Packages',
        heading: 'Preventive Screening Pathways',
        body: 'Structured outpatient checkup programs (sample overview).',
        cards: [
          {
            title: 'Annual Wellness Screening',
            meta: 'Sample Package',
            description: 'Comprehensive physical exam with foundational lab panel.',
          },
          {
            title: 'Heart Health Assessment',
            meta: 'Cardiology',
            description: 'Resting ECG, lipid profile, and physician consultation.',
          },
          {
            title: 'Pediatric Growth Check',
            meta: 'Pediatrics',
            description: 'Age-specific developmental milestones and vaccination review.',
          },
        ],
      },
      experience: {
        eyebrow: 'Patient Guidance',
        heading: 'Preparing for Your Visit',
        body: 'Clear expectations prior to arrival at our clinic.',
        cards: [
          {
            title: 'Appointment Callback',
            meta: 'Review Queue',
            description: 'Online requests are reviewed by front-desk staff to confirm exact slots.',
          },
          {
            title: 'Bring Prior Records',
            meta: 'Checklist',
            description: 'Carry medication lists and recent diagnostic reports when attending.',
          },
          {
            title: 'Emergency Disclaimer',
            meta: 'Important',
            description: 'For acute emergencies, contact local emergency services immediately.',
          },
        ],
      },
      galleryHeading: 'Clinic & Facilities (Sample Photos)',
      galleryCaptions: [
        'Welcoming Patient Reception',
        'Modern Diagnostic Suite',
        'Outpatient Consultation Room',
        'Accessible Care Wing',
      ],
      testimonialsHeading: 'Patient Feedback (Sample Placeholders)',
      testimonials: [
        {
          quote:
            'Clear department info and polite coordinator callback made scheduling straightforward.',
          author: 'Sample Patient A',
          role: 'Outpatient Visit (Sample)',
        },
        {
          quote: 'Placeholder review — replace with clinic-approved patient feedback only.',
          author: 'Sample Patient B',
          role: 'Preventive Care (Sample)',
        },
      ],
      hours: {
        eyebrow: 'Visiting Hours',
        heading: 'Outpatient Hours (Sample)',
        body: 'Verify active holiday schedules directly with reception.',
        rows: [
          { label: 'Mon – Fri', value: '8:00 AM – 6:30 PM (Sample)' },
          { label: 'Saturday', value: '9:00 AM – 2:00 PM (Sample)' },
          { label: 'Emergencies', value: 'Call local emergency services — do not use web form' },
        ],
      },
      location: {
        eyebrow: 'Location & Desk',
        heading: 'Clinic Contact Details (Sample)',
        body: 'Sample placeholder clinic address and reception details.',
        rows: [
          { label: 'Address (Sample)', value: '220 Wellness Pavilion, Medical Row (Sample)' },
          { label: 'Reception Email', value: sampleEmail },
          { label: 'Desk Line (Sample)', value: '+1 (555) 018-4490 (Sample placeholder)' },
        ],
      },
      form: {
        navLabel: 'Appointments',
        heading: 'Request an Appointment',
        subtext:
          'Submit preferred date and party size (1–20); front-desk staff confirms availability by email.',
        buttonLabel: 'Request Appointment',
      },
    };
  }

  // Shared flexible builder across travel, business, event, photography, personal
  const configByDomain: Record<
    'travel' | 'business' | 'event' | 'photography' | 'personal',
    {
      formMode: 'contact' | 'reservation';
      primary: string;
      accent: string;
      seoLabel: string;
      heroEyebrow: string;
      heroHeadline: string;
      cta1: string;
      cta2: string;
      navCatalog: string;
      navSpecials: string;
      items: GeneratedSiteSpec['catalog']['items'];
      cards: GeneratedSiteSpec['specials']['cards'];
      formHeading: string;
      formBtn: string;
    }
  > = {
    travel: {
      formMode: 'reservation',
      primary: '#0EA5E9',
      accent: '#F59E0B',
      seoLabel: 'Curated Journeys & Travel Planning',
      heroEyebrow: 'Curated Expeditions & Slow Travel',
      heroHeadline: `Unforgettable Journeys With ${cleanName}.`,
      cta1: 'Request Itinerary',
      cta2: 'Explore Trips',
      navCatalog: 'Destinations',
      navSpecials: 'Itineraries',
      items: [
        {
          title: 'Coastal Heritage Route',
          category: 'Coastal',
          price: '7 Days',
          badge: 'Popular',
          description: 'Guided cliff walks, boutique stays, and harbor cuisine experiences.',
        },
        {
          title: 'Alpine Ridge Escape',
          category: 'Mountain',
          price: '5 Days',
          description: 'Scenic rail transfers, mountain lodges, and sunrise ridge hikes.',
        },
        {
          title: 'Kyoto Craft & Tea Trail',
          category: 'Cultural',
          price: '8 Days',
          badge: 'Curated',
          description: 'Artisan workshops, temple gardens, and traditional ryokan hospitality.',
        },
        {
          title: 'Desert Starlight Camp',
          category: 'Adventure',
          price: '4 Days',
          description: 'Private 4x4 canyon routes with astronomer-guided night skies.',
        },
        {
          title: 'Mediterranean Island Hop',
          category: 'Coastal',
          price: '10 Days',
          description: 'Ferry-connected coves, vineyard lunches, and relaxed coastal towns.',
        },
        {
          title: 'Nordic Fjord Wellness',
          category: 'Mountain',
          price: '6 Days',
          description: 'Fjord kayaking paired with wood-fired sauna retreats.',
        },
      ],
      cards: [
        {
          title: 'Custom Group Planning',
          meta: 'Private',
          description: 'Flexible departure dates adapted for couples, families, or teams.',
        },
        {
          title: 'Local Vet Guides',
          meta: 'Trusted Hosts',
          description: 'Partnering directly with regional storytellers and boutique properties.',
        },
        {
          title: 'Clear Enquiry Workflow',
          meta: 'No Auto-Charge',
          description: 'Request travel dates first and finalize quotes with an advisor.',
        },
      ],
      formHeading: 'Request a Trip Quote',
      formBtn: 'Request Travel Dates',
    },
    business: {
      formMode: 'contact',
      primary: '#E5142B',
      accent: '#3B82F6',
      seoLabel: 'Advisory, Operations & Corporate Solutions',
      heroEyebrow: 'Strategic Corporate Advisory',
      heroHeadline: `Execution Clarity for Modern Teams — ${cleanName}.`,
      cta1: 'Book Discovery Call',
      cta2: 'Our Services',
      navCatalog: 'Services',
      navSpecials: 'Case Results',
      items: [
        {
          title: 'Revenue Operations Audit',
          category: 'Strategy',
          badge: 'Core',
          description: 'Pipeline diagnostics, CRM hygiene, and forecasting cadence setup.',
        },
        {
          title: 'Cloud Cost & Security Review',
          category: 'Technology',
          description: 'Architecture hardening, access control audits, and infra right-sizing.',
        },
        {
          title: 'Go-to-Market Launch Desk',
          category: 'Growth',
          badge: 'Fast-Track',
          description: 'Positioning workshops, landing funnels, and partner playbooks.',
        },
        {
          title: 'Financial Ops & Reporting',
          category: 'Operations',
          description: 'Monthly KPI dashboards and cashflow visibility frameworks.',
        },
        {
          title: 'Compliance Readiness',
          category: 'Technology',
          description: 'Policy documentation, audit trails, and least-privilege reviews.',
        },
        {
          title: 'Executive Enablement',
          category: 'Strategy',
          description: 'Quarterly planning offsites and OKR alignment systems.',
        },
      ],
      cards: [
        {
          title: 'Fixed-Scope Sprints',
          meta: '4–6 Weeks',
          description: 'Transparent deliverables with weekly executive check-ins.',
        },
        {
          title: 'Cross-Functional Squads',
          meta: 'Senior Only',
          description: 'Work directly with principal operators from day one.',
        },
        {
          title: 'Measurable Handover',
          meta: 'Playbooks',
          description: 'Every engagement ends with documented runbooks and training.',
        },
      ],
      formHeading: 'Schedule a Consultation Enquiry',
      formBtn: 'Send Business Enquiry',
    },
    event: {
      formMode: 'contact',
      primary: '#EC4899',
      accent: '#8B5CF6',
      seoLabel: 'Summit Schedule, Speakers & Registration',
      heroEyebrow: 'Annual Conference & Live Gatherings',
      heroHeadline: `Connect, Learn & Build at ${cleanName}.`,
      cta1: 'Register Interest',
      cta2: 'View Schedule',
      navCatalog: 'Schedule',
      navSpecials: 'Passes',
      items: [
        {
          title: 'Opening Keynote: Resilient Cloud',
          category: 'Main Stage',
          price: '09:30 AM',
          badge: 'Keynote',
          description: 'Architectural lessons from zero-downtime static edge networks.',
        },
        {
          title: 'Design Systems at Speed',
          category: 'Design Track',
          price: '11:00 AM',
          description: 'Maintaining dark/light contrast, motion, and tokens at scale.',
        },
        {
          title: 'AI Blueprint Engineering',
          category: 'Builders Lab',
          price: '01:30 PM',
          badge: 'Workshop',
          description: 'Validating LLM structured outputs with strict schemas before deploy.',
        },
        {
          title: 'Zero-Cost Open Hosting',
          category: 'Main Stage',
          price: '03:00 PM',
          description: 'Combining MinIO object storage, containers, and local workers.',
        },
        {
          title: 'Security & Threat Modeling',
          category: 'Builders Lab',
          price: '04:15 PM',
          description: 'Defending multi-tenant apps against traversal and CSRF vectors.',
        },
        {
          title: 'Evening Founder Mixer',
          category: 'Community',
          price: '06:00 PM',
          description: 'Hosted roundtable networking with light refreshments.',
        },
      ],
      cards: [
        {
          title: 'Community Pass (Sample)',
          meta: '$0 RSVP',
          description: 'Access main stage talks and community showcase.',
        },
        {
          title: 'Builder Workshop Pass (Sample)',
          meta: '$49',
          badge: 'Popular',
          description: 'Includes hands-on labs, starter kits, and recordings.',
        },
        {
          title: 'Team Group Bundle (Sample)',
          meta: '$199',
          description: 'Seat allocation for 5 engineers or designers.',
        },
      ],
      formHeading: 'Attendee & Speaker Enquiry',
      formBtn: 'Submit RSVP Enquiry',
    },
    photography: {
      formMode: 'reservation',
      primary: '#F59E0B',
      accent: '#E5142B',
      seoLabel: 'Editorial, Portrait & Visual Storytelling',
      heroEyebrow: 'Visual Stories & Editorial Shoots',
      heroHeadline: `Timeless Frames Captured by ${cleanName}.`,
      cta1: 'Book a Session',
      cta2: 'View Collections',
      navCatalog: 'Collections',
      navSpecials: 'Packages',
      items: [
        {
          title: 'Editorial Brand Portraits',
          category: 'Editorial',
          price: 'From $350',
          badge: 'Signature',
          description: 'Natural-light portraits for founders, authors, and creative teams.',
        },
        {
          title: 'Architectural Spaces',
          category: 'Interiors',
          price: 'From $480',
          description: 'Balanced daylight and twilight interiors for hospitality & design.',
        },
        {
          title: 'Live Documentary & Events',
          category: 'Documentary',
          price: 'From $600',
          description: 'Candid storytelling across launches, performances, and galleries.',
        },
        {
          title: 'Fine Art Landscape Prints',
          category: 'Editorial',
          price: 'From $180',
          description: 'Archival pigment prints curated in limited numbered runs (Sample).',
        },
        {
          title: 'Hospitality & Culinary Sets',
          category: 'Interiors',
          price: 'From $420',
          description: 'Warm moody plates and atmosphere shots for menus and press.',
        },
        {
          title: 'Analogue Film Sessions',
          category: 'Documentary',
          price: 'From $390',
          description: 'Medium-format 120 film rolls with hand-scanned color grading.',
        },
      ],
      cards: [
        {
          title: 'Half-Day Studio Session',
          meta: '3 Hours',
          description: 'Creative direction, lighting setup, and 25 edited selects.',
        },
        {
          title: 'Full-Day Location Shoot',
          meta: '8 Hours',
          badge: 'Popular',
          description: 'Multi-scene coverage with fast gallery delivery.',
        },
        {
          title: 'Curated Print Editions',
          meta: 'Archival',
          description: 'Museum-grade paper options upon enquiry.',
        },
      ],
      formHeading: 'Check Shoot Availability',
      formBtn: 'Request Session Date',
    },
    personal: {
      formMode: 'contact',
      primary: '#E5142B',
      accent: '#38BDF8',
      seoLabel: 'Personal Space, Notes & Projects',
      heroEyebrow: 'Personal Website & Digital Garden',
      heroHeadline: `Welcome to ${cleanName}.`,
      cta1: 'Say Hello',
      cta2: 'Explore Highlights',
      navCatalog: 'Highlights',
      navSpecials: 'Focus',
      items: [
        {
          title: 'Weekend Web Experiments',
          category: 'Projects',
          badge: 'Featured',
          description: 'Small tools, micro-utilities, and interactive design studies.',
        },
        {
          title: 'Engineering & Product Notes',
          category: 'Writing',
          description: 'Concise essays on simple software, durability, and craft.',
        },
        {
          title: 'Open Source Contributions',
          category: 'Projects',
          description: 'Bug fixes, docs improvements, and starter templates shared openly.',
        },
        {
          title: 'Reading & Inspiration Log',
          category: 'Curated',
          description: 'Books, talks, and typography references worth revisiting.',
        },
        {
          title: 'Speaking & Workshops',
          category: 'Community',
          description: 'Slides and notes from local builder meetups.',
        },
        {
          title: 'Photography Roll',
          category: 'Curated',
          description: 'Quiet city walks and golden-hour travel frames.',
        },
      ],
      cards: [
        {
          title: 'Currently Building',
          meta: 'Active',
          description: 'Independent web projects focused on speed and clarity.',
        },
        {
          title: 'Open to Collaborations',
          meta: 'Remote',
          description: 'Happy to chat about product prototyping and advisory.',
        },
        {
          title: 'Quarterly Newsletter',
          meta: 'Sample',
          description: 'Occasional digest of essays and shipped side-projects.',
        },
      ],
      formHeading: 'Get in Touch',
      formBtn: 'Send Message',
    },
  };

  const cfg = configByDomain[domain];
  return {
    domain,
    formMode: cfg.formMode,
    theme: {
      primaryColor: cfg.primary,
      accentColor: cfg.accent,
      backgroundColor: '#0B0B0E',
      surfaceColor: '#141419',
      textColor: '#F8FAFC',
      fontFamily: 'plus-jakarta',
      mode: 'dark',
    },
    seoTitle: `${cleanName} — ${cfg.seoLabel}`,
    seoDescription:
      summary ||
      `${cleanName}: ${cfg.seoLabel} built with responsive sections and contact enquiry.`,
    brandName: cleanName,
    brandTagline: cfg.seoLabel,
    hero: {
      eyebrow: cfg.heroEyebrow,
      headline: cfg.heroHeadline,
      subtext:
        summary ||
        `${cleanName} presents curated offerings, clear sections, visual galleries, and direct interactive enquiries.`,
      primaryCtaLabel: cfg.cta1,
      secondaryCtaLabel: cfg.cta2,
    },
    story: {
      eyebrow: 'About',
      heading: `The Story Behind ${cleanName}`,
      body: `${cleanName} focuses on thoughtful execution, transparent communication, and tailored experiences for every visitor.`,
      highlights: [
        { label: 'Focus', value: cfg.seoLabel },
        { label: 'Availability', value: 'Accepting enquiries via form below' },
        { label: 'Hosting', value: 'Published on CloudNest static edge' },
      ],
    },
    leader: {
      eyebrow: 'Leadership & Craft',
      heading: 'People & Approach',
      body: 'Every detail is structured so visitors can evaluate offerings, browse visuals, and reach out effortlessly.',
      highlights: [
        {
          title: 'Clear Presentation',
          badge: 'Responsive',
          description: 'Clean hierarchy across mobile, tablet, and desktop viewports.',
        },
        {
          title: 'Verified Enquiries',
          badge: 'Interactive',
          description: 'Built-in validation logs every submission safely for review.',
        },
      ],
    },
    catalog: {
      navLabel: cfg.navCatalog,
      eyebrow: cfg.navCatalog,
      heading: `Explore ${cfg.navCatalog}`,
      subheading: 'Filter items interactively by category.',
      items: cfg.items,
    },
    specials: {
      navLabel: cfg.navSpecials,
      eyebrow: 'Highlights',
      heading: cfg.navSpecials,
      body: 'Focused offerings and tailored highlights.',
      cards: cfg.cards,
    },
    experience: {
      eyebrow: 'What to Expect',
      heading: 'Designed for Clarity & Speed',
      body: 'Every section connects smoothly to clear calls to action.',
      cards: cfg.cards,
    },
    galleryHeading: 'Visual Showcase',
    galleryCaptions: ['Featured Highlight', 'Detail View', 'In Practice', 'Studio Moment'],
    testimonialsHeading: 'Testimonials (Sample Placeholders)',
    testimonials: [
      {
        quote: 'Thoughtful attention to detail and effortless navigation across devices.',
        author: 'Sample Client A',
        role: 'Partner (Sample)',
      },
      {
        quote: 'Placeholder testimonial — replace with real feedback before launch.',
        author: 'Sample Client B',
        role: 'Client (Sample)',
      },
    ],
    hours: {
      eyebrow: 'Schedule',
      heading: 'Hours & Availability (Sample)',
      body: 'Sample schedule placeholders.',
      rows: [
        { label: 'Weekdays', value: '9:00 AM – 6:00 PM (Sample)' },
        { label: 'Weekends', value: 'By Appointment (Sample)' },
        { label: 'Response Time', value: 'Within 1–2 business days (Sample)' },
      ],
    },
    location: {
      eyebrow: 'Contact Details',
      heading: 'Connect With Us (Sample)',
      body: 'Replace placeholder location & phone details prior to launch.',
      rows: [
        { label: 'Location (Sample)', value: '120 Central Avenue, Suite 4B (Sample)' },
        { label: 'Email', value: sampleEmail },
        { label: 'Phone (Sample)', value: '+1 (555) 012-7700 (Sample placeholder)' },
      ],
    },
    form: {
      navLabel: 'Contact',
      heading: cfg.formHeading,
      subtext: 'Send a validated enquiry directly to the site owner dashboard.',
      buttonLabel: cfg.formBtn,
    },
  };
}

export function buildWebsiteBlueprintFromSpec(
  spec: GeneratedSiteSpec,
  options?: AiSiteGenerationOptions,
): WebsiteBlueprint {
  const category = spec.domain;
  const navigation = [
    { label: 'About', href: '#about' },
    { label: spec.catalog.navLabel, href: '#features' },
    { label: spec.specials.navLabel, href: '#specials' },
    { label: 'Gallery', href: '#gallery' },
    { label: spec.form.navLabel, href: '#contact' },
  ];

  const requestedExtraPages = (options?.requiredPages ?? [])
    .map((p) => p.trim())
    .filter((p) => p && !/^home$/i.test(p))
    .slice(0, 4);

  const pages = [
    {
      name: 'Home',
      path: '/',
      purpose: `Primary landing showcase for ${spec.brandName}`,
      sections: [
        'Navbar',
        'Hero',
        'About',
        'Team/Highlights',
        spec.catalog.navLabel,
        spec.specials.navLabel,
        'Gallery',
        'Contact/Form',
        'Footer',
      ],
    },
    ...requestedExtraPages.map((pageName) => {
      const slugPart =
        pageName
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '') || 'page';
      return {
        name: pageName.slice(0, 40),
        path: `/${slugPart}`,
        purpose: `Dedicated ${pageName} subpage linked from navigation`,
        sections: ['Navbar', pageName, 'Contact CTA', 'Footer'],
      };
    }),
  ];

  const interactions = [
    'Mobile drawer menu toggle',
    'Category filter tabs with live count updates',
    'Accessible gallery lightbox modal with ESC close',
    'Validated public form submission to /api/forms/submit',
  ];
  if (category === 'ecommerce') {
    interactions.push('Interactive demo shopping bag with subtotal and order enquiry handoff');
  }

  return websiteBlueprintSchema.parse({
    version: 1,
    category,
    purpose: spec.seoDescription,
    targetAudience: `Visitors and prospective customers of ${spec.brandName}`,
    navigation,
    pages,
    sections: [
      {
        id: 'blk_hero',
        type: 'hero',
        title: spec.hero.headline,
        summary: spec.hero.subtext,
        interactiveElements: ['Primary CTA', 'Secondary CTA'],
      },
      {
        id: 'blk_about',
        type: 'section',
        title: spec.story.heading,
        summary: spec.story.body.slice(0, 180),
        interactiveElements: [],
      },
      {
        id: 'blk_leader',
        type: 'section',
        title: spec.leader.heading,
        summary: spec.leader.body.slice(0, 180),
        interactiveElements: [],
      },
      {
        id: 'blk_catalog',
        type: 'features',
        title: spec.catalog.heading,
        summary: spec.catalog.subheading || `${spec.catalog.items.length} categorized entries`,
        interactiveElements:
          category === 'ecommerce'
            ? ['Category Filter', 'Demo Add-to-Bag Cart']
            : ['Category Filter'],
      },
      {
        id: 'blk_specials',
        type: 'section',
        title: spec.specials.heading,
        summary: spec.specials.body || spec.specials.heading,
        interactiveElements: ['Section CTA'],
      },
      {
        id: 'blk_gallery',
        type: 'gallery',
        title: spec.galleryHeading,
        summary: `${spec.galleryCaptions.length} gallery frames`,
        interactiveElements: ['Lightbox Preview'],
      },
      {
        id: 'blk_contact',
        type: 'contact',
        title: spec.form.heading,
        summary: spec.form.subtext || spec.form.heading,
        interactiveElements: ['Client + Server Validation', 'HMAC Anti-Spam Token'],
      },
    ],
    components: [
      'ResponsiveNavbar',
      'HeroBanner',
      'StorySplit',
      'CategoryFilterGrid',
      'LightboxGallery',
      'ValidatedLeadForm',
      'MultiColumnFooter',
    ],
    designSystem: {
      primaryColor: spec.theme.primaryColor,
      accentColor: spec.theme.accentColor,
      backgroundColor: spec.theme.backgroundColor,
      surfaceColor: spec.theme.surfaceColor,
      textColor: spec.theme.textColor,
      mode: spec.theme.mode,
      fontFamily: spec.theme.fontFamily,
      borderRadius: '2xl',
      layoutTone:
        options?.designPreference?.trim() || `${spec.theme.mode} editorial SaaS-grade layout`,
    },
    responsiveBehavior:
      'Fluid grid auto-fit cards, collapsible mobile hamburger menu under 820px, and touch-safe full-width controls.',
    functionalRequirements: options?.requiredFunctionality?.length
      ? options.requiredFunctionality
      : interactions,
    requiredAssets: spec.galleryCaptions.map(
      (cap, idx) => `Curated stock image ${idx + 1}: ${cap}`,
    ),
    formsAndInteractions: {
      formMode: spec.formMode,
      submitEndpoint: '/api/forms/submit',
      demoNotice:
        category === 'ecommerce'
          ? 'Demo Storefront: cart prepares an order enquiry only; no real payment transaction occurs.'
          : 'Sample placeholder hours/addresses are marked clearly until edited by the site owner.',
      interactions,
    },
  });
}

export function applyGenerationOverridesAndPages(
  doc: BuilderDocument,
  spec: GeneratedSiteSpec,
  options?: AiSiteGenerationOptions,
): BuilderDocument {
  const nextDoc = structuredClone(doc);

  if (options?.preferredPrimaryColor) {
    nextDoc.theme.primaryColor = options.preferredPrimaryColor;
  }
  if (options?.preferredMode === 'light') {
    nextDoc.theme.mode = 'light';
    nextDoc.theme.backgroundColor = '#F8FAFC';
    nextDoc.theme.surfaceColor = '#FFFFFF';
    nextDoc.theme.textColor = '#0F172A';
  } else if (options?.preferredMode === 'dark') {
    nextDoc.theme.mode = 'dark';
    nextDoc.theme.backgroundColor = '#0B0B0E';
    nextDoc.theme.surfaceColor = '#141419';
    nextDoc.theme.textColor = '#F8FAFC';
  }

  // Enable interactive demo cart tray on ecommerce catalogs
  if (spec.domain === 'ecommerce') {
    const homeBlocks = nextDoc.pages[0]?.blocks ?? [];
    const cat = homeBlocks.find((b) => b.id === 'blk_catalog');
    if (cat) {
      cat.props = { ...cat.props, enableCart: true };
    }
  }

  // Generate requested multi-page subpages with shared navbar/footer
  const requestedExtra = (options?.requiredPages ?? [])
    .map((p) => p.trim())
    .filter((p) => p && !/^home$/i.test(p))
    .slice(0, 4);

  const homeBlocks = nextDoc.pages[0]?.blocks ?? [];
  const navBlock = homeBlocks.find((b) => b.type === 'navbar');
  const footerBlock = homeBlocks.find((b) => b.type === 'footer');

  for (const pageName of requestedExtra) {
    const slugPart =
      pageName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'page';
    const path = `/${slugPart}`;
    if (nextDoc.pages.some((p) => p.path === path)) continue;

    const matchingBlock = /about|story/i.test(pageName)
      ? homeBlocks.find((b) => b.id === 'blk_about')
      : /contact|reserve|appoint|book|enquir/i.test(pageName)
        ? homeBlocks.find((b) => b.id === 'blk_contact')
        : /gallery|photo/i.test(pageName)
          ? homeBlocks.find((b) => b.id === 'blk_gallery')
          : homeBlocks.find((b) => b.id === 'blk_catalog');

    const pageBlocks: BuilderBlock[] = [
      ...(navBlock ? [structuredClone(navBlock)] : []),
      {
        id: `blk_${slugPart}_hero`,
        type: 'hero',
        style: {
          backgroundColor: '',
          textColor: '',
          accentColor: '',
          paddingY: 'md',
          textAlign: 'left',
          animation: 'fade-up',
        },
        props: {
          eyebrow: spec.brandName,
          headline: `${pageName} — ${spec.brandName}`,
          subtext: spec.hero.subtext,
          primaryLabel: spec.form.buttonLabel,
          primaryHref: '#contact',
          secondaryLabel: 'Back to Home',
          secondaryHref: 'index.html',
          imageUrl: '',
        },
      },
      ...(matchingBlock ? [structuredClone(matchingBlock)] : []),
      ...(footerBlock ? [structuredClone(footerBlock)] : []),
    ];

    nextDoc.pages.push({
      id: `page_${slugPart}`,
      name: pageName.slice(0, 40),
      path,
      seo: {
        title: `${pageName} | ${spec.brandName}`,
        description: spec.seoDescription,
        ogImageUrl: '',
      },
      blocks: pageBlocks,
    });
  }

  return nextDoc;
}
