'use client';

import { useRouter } from 'next/navigation';
import { LandingNavbar } from '@/components/landing/navbar';
import { HeroSection } from '@/components/landing/hero-section';
import { TechAndFeaturesSection } from '@/components/landing/tech-and-features';
import { WorkflowAndTerminalSection } from '@/components/landing/workflow-and-terminal';
import { TemplatesCarousel } from '@/components/landing/templates-carousel';
import { PricingAndSocialSection } from '@/components/landing/pricing-and-social';
import { FaqAndFooterSection } from '@/components/landing/faq-and-footer';
import { useAuth } from '@/hooks/use-auth';

export default function HomePage() {
  const router = useRouter();
  const { user } = useAuth();

  const handleGetStarted = () => {
    router.push(user ? '/dashboard' : '/login');
  };

  return (
    <div className="cloudnest-backdrop relative min-h-screen">
      <LandingNavbar />

      <main>
        <HeroSection onGetStarted={handleGetStarted} />
        <TechAndFeaturesSection />
        <WorkflowAndTerminalSection />
        <TemplatesCarousel onSelectTemplate={handleGetStarted} />
        <PricingAndSocialSection onSelectPlan={() => handleGetStarted()} />
        <FaqAndFooterSection onGetStarted={handleGetStarted} />
      </main>
    </div>
  );
}
