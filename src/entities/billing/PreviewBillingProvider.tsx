import { useCallback, useMemo, useState, type ReactNode } from 'react';
import { demoPlans } from './demo';
import { PreviewBillingContext, type PreviewPlan } from './preview-context';

export function PreviewBillingProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState(() => ({
    plans: demoPlans.map((plan) => ({
      ...plan,
      code: plan.id.toUpperCase(),
      period: 'MONTHLY',
      currency: 'VND',
      version: 1,
      active: true,
    })) as PreviewPlan[],
    history: [] as { id: string; action: string; reason: string }[],
  }));
  const savePlan = useCallback((plan: PreviewPlan, reason: string) => {
    const entry = {
      id: crypto.randomUUID(),
      action: `${plan.name} · version ${plan.version}`,
      reason,
    };
    setState((current) => ({
      plans: current.plans.some((item) => item.id === plan.id)
        ? current.plans.map((item) => (item.id === plan.id ? plan : item))
        : [...current.plans, plan],
      history: [entry, ...current.history],
    }));
  }, []);
  const retirePlan = useCallback((id: string, reason: string) => {
    const entryId = crypto.randomUUID();
    setState((current) => {
      const plan = current.plans.find((item) => item.id === id);
      if (!plan || !plan.active) return current;
      return {
        plans: current.plans.map((item) => (item.id === id ? { ...item, active: false } : item)),
        history: [
          { id: entryId, action: `${plan.name} retired in preview`, reason },
          ...current.history,
        ],
      };
    });
  }, []);
  const value = useMemo(() => ({ ...state, savePlan, retirePlan }), [state, savePlan, retirePlan]);
  return <PreviewBillingContext.Provider value={value}>{children}</PreviewBillingContext.Provider>;
}
