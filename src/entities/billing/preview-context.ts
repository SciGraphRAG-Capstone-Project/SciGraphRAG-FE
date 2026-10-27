import { createContext, useContext } from 'react';

export interface PreviewPlan {
  id: string;
  code: string;
  period: string;
  currency: string;
  name: string;
  price: number;
  credits: number;
  projects: number;
  papers: number;
  members: number;
  version: number;
  active: boolean;
}

export const PreviewBillingContext = createContext<{
  plans: PreviewPlan[];
  history: { id: string; action: string; reason: string }[];
  savePlan: (plan: PreviewPlan, reason: string) => void;
  retirePlan: (id: string, reason: string) => void;
} | null>(null);

export function usePreviewBilling() {
  const context = useContext(PreviewBillingContext);
  if (!context) throw new Error('Billing previews require PreviewBillingProvider');
  return context;
}

export function planFeatures(plan: PreviewPlan) {
  const number = (value: number) => new Intl.NumberFormat('en-US').format(value);
  return [
    `${number(plan.projects)} active research ${plan.projects === 1 ? 'project' : 'projects'}`,
    `${number(plan.papers)} papers per project`,
    `${number(plan.members)} project members`,
    `${number(plan.credits)} sample AI credits`,
  ];
}

export function planPeriod(period: string) {
  return (
    ({ MONTHLY: 'month', QUARTERLY: 'quarter', YEARLY: 'year' } as Record<string, string>)[
      period
    ] ?? period.toLowerCase()
  );
}
