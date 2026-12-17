import { createContext, lazy, Suspense, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useAuth } from './AuthContext';

const WorkRecordDialog = lazy(() => import('@/features/work/WorkRecordDialog'));
const PaymentDialog = lazy(() => import('@/features/payments/PaymentDialog'));
const PaymentDetailDialog = lazy(() => import('@/features/payments/PaymentDetailDialog'));
const EmployeeFormDialog = lazy(() => import('@/features/employees/EmployeeFormDialog'));
const ProjectFormDialog = lazy(() => import('@/features/projects/ProjectFormDialog'));

const QuickActionsContext = createContext(null);

/**
 * App-wide dialogs, reachable from any page, the top bar, the mobile quick-action
 * button and keyboard shortcuts (W = record work, P = record payment).
 */
export function QuickActionsProvider({ children }) {
  const { can, status } = useAuth();
  const [dialog, setDialog] = useState(null); // { type, props }
  const [mounted, setMounted] = useState({});

  const open = useCallback((type, props = {}) => {
    setMounted((m) => ({ ...m, [type]: true }));
    setDialog({ type, props });
  }, []);
  const close = useCallback(() => setDialog((d) => (d ? { ...d, closing: true } : d)), []);
  const isOpen = (type) => dialog?.type === type && !dialog.closing;
  const propsFor = (type) => (dialog?.type === type ? dialog.props : {});

  const api = useMemo(() => ({
    recordWork: (preset) => open('work', { preset }),
    editWork: (recordId) => open('work', { recordId }),
    recordPayment: (preset) => open('payment', { preset }),
    viewPayment: (paymentId) => open('paymentDetail', { paymentId }),
    addEmployee: (onSaved) => open('employee', { onSaved }),
    editEmployee: (employee) => open('employee', { employee }),
    addProject: (onSaved) => open('project', { onSaved }),
    editProject: (project) => open('project', { project }),
  }), [open]);

  useEffect(() => {
    if (status !== 'authenticated') return undefined;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || dialog && !dialog.closing) return;
      const t = e.target;
      if (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
      if (document.querySelector('[role="dialog"], [role="presentation"].MuiPopover-root')) return;
      const key = e.key.toLowerCase();
      if (key === 'w' && can('work:write')) {
        e.preventDefault();
        api.recordWork();
      } else if (key === 'p' && can('payments:write')) {
        e.preventDefault();
        api.recordPayment();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [api, can, status, dialog]);

  return (
    <QuickActionsContext.Provider value={api}>
      {children}
      <Suspense fallback={null}>
        {mounted.work && <WorkRecordDialog open={isOpen('work')} onClose={close} {...propsFor('work')} />}
        {mounted.payment && <PaymentDialog open={isOpen('payment')} onClose={close} {...propsFor('payment')} />}
        {mounted.paymentDetail && <PaymentDetailDialog open={isOpen('paymentDetail')} onClose={close} {...propsFor('paymentDetail')} />}
        {mounted.employee && <EmployeeFormDialog open={isOpen('employee')} onClose={close} {...propsFor('employee')} />}
        {mounted.project && <ProjectFormDialog open={isOpen('project')} onClose={close} {...propsFor('project')} />}
      </Suspense>
    </QuickActionsContext.Provider>
  );
}

export function useQuickActions() {
  const ctx = useContext(QuickActionsContext);
  if (!ctx) throw new Error('useQuickActions must be used inside QuickActionsProvider');
  return ctx;
}
