import { App, type ModalFuncProps } from 'antd';
import { MutationFeedback } from '@/shared/components/MutationFeedback';

type Confirmation = Omit<ModalFuncProps, 'onOk'> & { onOk: () => Promise<unknown> };

export function useConfirmMutation() {
  const { modal } = App.useApp();
  return async ({ onOk, ...options }: Confirmation) => {
    const confirmation = modal.confirm({
      ...options,
      onOk: async () => {
        try {
          await onOk();
        } catch (error) {
          confirmation.update({
            content: (
              <div className="page-stack">
                {options.content}
                <MutationFeedback error={error} />
              </div>
            ),
          });
          throw error;
        }
      },
    });
    // Await mode keeps failed commands open without Ant rethrowing into an event handler.
    await confirmation;
  };
}
