import { useState } from 'react';
import { Link, NavLink, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Button,
  Descriptions,
  Drawer,
  Form,
  Input,
  InputNumber,
  Modal,
  Select,
  Space,
  Table,
  Tag,
  Tabs,
} from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { demoPayments, formatVnd } from '@/entities/billing/demo';
import {
  usePreviewBilling,
  subscriptionStates,
  type PreviewPlan as AdminPlan,
} from '@/entities/billing';
import { PreviewFeedback, PreviewPage, StatGrid } from '@/shared/components/PreviewPage';

function AdminCommercialNavigation() {
  return (
    <nav className="section-links" aria-label="Commercial administration">
      <NavLink to="/admin/plans">Plans</NavLink>
      <NavLink to="/admin/subscriptions">Subscriptions</NavLink>
      <NavLink to="/admin/payments">Payments</NavLink>
      <NavLink to="/admin/credits">Credit adjustments</NavLink>
      <NavLink to="/admin/reconciliation">Reconciliation</NavLink>
    </nav>
  );
}

type PlanForm = Omit<AdminPlan, 'id' | 'active' | 'version'> & { reason: string };

export function AdminPlans() {
  const { plans, history, savePlan, retirePlan } = usePreviewBilling();
  const [editing, setEditing] = useState<AdminPlan>();
  const [open, setOpen] = useState(false);
  const [retiring, setRetiring] = useState<AdminPlan>();
  const [feedback, setFeedback] = useState('');
  const [form] = Form.useForm<PlanForm>();
  const [retireForm] = Form.useForm<{ reason: string }>();
  return (
    <PreviewPage
      title="Plan administration"
      description="Manage plan offers while preserving the versions held by existing subscriptions."
      actions={
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => {
            form.resetFields();
            setEditing(undefined);
            setOpen(true);
          }}
        >
          Create plan preview
        </Button>
      }
    >
      <AdminCommercialNavigation />
      <Alert
        showIcon
        type="info"
        title="Fictional offers and limits"
        description="Plan changes update the offers throughout this browser preview. Existing subscription, payment, and credit records are never rewritten."
      />
      <section className="surface preview-table">
        <Table<AdminPlan>
          rowKey="id"
          dataSource={plans}
          pagination={false}
          scroll={{ x: 900 }}
          columns={[
            {
              title: 'Plan',
              dataIndex: 'name',
              render: (name: string, plan) => (
                <>
                  <span className="record-title">{name}</span>
                  <span className="record-subtitle">Version {plan.version}</span>
                </>
              ),
            },
            {
              title: 'Price',
              dataIndex: 'price',
              render: (price: number, plan) => (
                <>
                  {formatVnd(price)}
                  <span className="record-subtitle">{plan.period.toLowerCase()}</span>
                </>
              ),
            },
            { title: 'Credits', dataIndex: 'credits' },
            {
              title: 'Projects / Papers / Members',
              render: (_, plan) => `${plan.projects} / ${plan.papers} / ${plan.members}`,
            },
            {
              title: 'Offer',
              dataIndex: 'active',
              render: (active: boolean) => (
                <Tag color={active ? 'green' : 'default'}>{active ? 'Active' : 'Retired'}</Tag>
              ),
            },
            {
              title: 'Actions',
              render: (_, plan) => (
                <Space>
                  <Button
                    onClick={() => {
                      setEditing(plan);
                      form.setFieldsValue({ ...plan, reason: '' });
                      setOpen(true);
                    }}
                  >
                    New version
                  </Button>
                  <Button
                    disabled={!plan.active}
                    onClick={() => {
                      retireForm.resetFields();
                      setRetiring(plan);
                    }}
                  >
                    Retire
                  </Button>
                </Space>
              ),
            },
          ]}
        />
      </section>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <section className="surface panel">
        <h2>Preview change history</h2>
        {history.length ? (
          history.map((item) => (
            <div className="summary-line" key={item.id}>
              <strong>{item.action}</strong>
              <span className="muted small">{item.reason}</span>
            </div>
          ))
        ) : (
          <p className="muted">No plan changes have been previewed.</p>
        )}
      </section>
      <Modal
        title={editing ? `New version of ${editing.name}` : 'Create a plan offer'}
        open={open}
        onCancel={() => setOpen(false)}
        onOk={() => form.submit()}
        okText="Apply plan preview"
        width={700}
        destroyOnHidden
      >
        <Form
          form={form}
          layout="vertical"
          initialValues={{
            price: 0,
            credits: 100,
            projects: 1,
            papers: 20,
            members: 2,
            period: 'MONTHLY',
            currency: 'VND',
          }}
          onFinish={(values) => {
            if (plans.some((plan) => plan.id !== editing?.id && plan.code === values.code)) {
              form.setFields([
                { name: 'code', errors: ['This plan code already exists in the sample offers.'] },
              ]);
              return;
            }
            const id = editing?.id ?? crypto.randomUUID();
            const version = (editing?.version ?? 0) + 1;
            const { reason, ...offer } = values;
            savePlan(
              { ...offer, name: offer.name.trim(), id, version, active: true },
              reason.trim(),
            );
            setFeedback(
              'Plan version added to this view. No published offer or existing subscription was changed.',
            );
            setOpen(false);
          }}
        >
          <Form.Item
            name="name"
            label="Plan name"
            rules={[{ required: true, whitespace: true, message: 'Enter a plan name.' }]}
          >
            <Input maxLength={100} />
          </Form.Item>
          <div className="form-grid">
            <Form.Item
              name="code"
              label="Plan code"
              rules={[
                {
                  required: true,
                  pattern: /^[A-Z][A-Z0-9_]{2,31}$/,
                  message:
                    'Use 3–32 uppercase letters, digits, or underscores, starting with a letter.',
                },
              ]}
            >
              <Input disabled={Boolean(editing)} maxLength={32} />
            </Form.Item>
            <Form.Item name="period" label="Billing period" rules={[{ required: true }]}>
              <Select
                options={['MONTHLY', 'QUARTERLY', 'YEARLY'].map((value) => ({
                  value,
                  label: value.toLowerCase(),
                }))}
              />
            </Form.Item>
          </div>
          <Form.Item name="currency" label="Currency">
            <Input readOnly />
          </Form.Item>
          <div className="form-grid">
            {[
              { name: 'price', label: 'Price per billing period · VND', min: 0 },
              { name: 'credits', label: 'Included credits', min: 0 },
              { name: 'projects', label: 'Active project limit', min: 1 },
              { name: 'papers', label: 'Papers per project', min: 1 },
              { name: 'members', label: 'Members per project', min: 1 },
            ].map((field) => (
              <Form.Item
                key={field.name}
                name={field.name}
                label={field.label}
                rules={[
                  {
                    required: true,
                    type: 'number',
                    min: field.min,
                    message: `Use an integer of at least ${field.min}.`,
                  },
                ]}
              >
                <InputNumber
                  min={field.min}
                  max={100000000}
                  precision={0}
                  style={{ width: '100%' }}
                />
              </Form.Item>
            ))}
          </div>
          <Form.Item
            name="reason"
            label="Administrative reason"
            rules={[
              { required: true, whitespace: true, message: 'Explain the proposed plan change.' },
            ]}
          >
            <Input.TextArea rows={3} maxLength={2000} />
          </Form.Item>
        </Form>
      </Modal>
      <Modal
        title={`Retire ${retiring?.name ?? 'plan'}?`}
        open={Boolean(retiring)}
        onCancel={() => setRetiring(undefined)}
        onOk={() => retireForm.submit()}
        okText="Preview retirement"
        destroyOnHidden
      >
        <p>
          Retirement would stop new selections while preserving existing plan versions and
          subscriptions.
        </p>
        <Form
          form={retireForm}
          layout="vertical"
          onFinish={(values) => {
            if (!retiring) return;
            retirePlan(retiring.id, values.reason.trim());
            setFeedback('Offer retired in this view. Existing records were retained.');
            setRetiring(undefined);
          }}
        >
          <Form.Item
            name="reason"
            label="Administrative reason"
            rules={[
              { required: true, whitespace: true, message: 'Explain the proposed retirement.' },
            ]}
          >
            <Input.TextArea rows={3} maxLength={2000} />
          </Form.Item>
        </Form>
      </Modal>
    </PreviewPage>
  );
}

const subscriptions = [
  {
    id: 'SUB-1024',
    user: 'Mira Chen',
    plan: 'Research · v1',
    status: 'Active',
    period: '24 Oct – 23 Nov 2026',
  },
  {
    id: 'SUB-1018',
    user: 'Jonas Weber',
    plan: 'Research team · v1',
    status: 'Past due',
    period: '18 Oct – 17 Nov 2026',
  },
  {
    id: 'SUB-1002',
    user: 'Amara Okafor',
    plan: 'Research · v1',
    status: 'Expired',
    period: '01 Sep – 30 Sep 2026',
  },
];

export function AdminSubscriptions() {
  const { plans } = usePreviewBilling();
  const [adjustmentForm] = Form.useForm();
  const action = Form.useWatch('action', adjustmentForm);
  const [status, setStatus] = useState('All');
  const [selected, setSelected] = useState<(typeof subscriptions)[number]>();
  const [feedback, setFeedback] = useState('');
  return (
    <PreviewPage
      title="Subscription administration"
      description="Inspect account entitlements and propose an auditable adjustment."
    >
      <AdminCommercialNavigation />
      <section className="surface preview-table">
        <div className="table-toolbar">
          <h2 style={{ margin: 0 }}>Account subscriptions</h2>
          <Select
            aria-label="Admin subscription status"
            value={status}
            onChange={setStatus}
            style={{ width: 170 }}
            options={['All', ...subscriptionStates.map((item) => item.label)].map((value) => ({
              value,
              label: value,
            }))}
          />
        </div>
        <Table
          rowKey="id"
          dataSource={subscriptions.filter((item) => status === 'All' || status === item.status)}
          pagination={false}
          scroll={{ x: 800 }}
          columns={[
            { title: 'Account', dataIndex: 'user' },
            { title: 'Subscription', dataIndex: 'id' },
            { title: 'Plan version', dataIndex: 'plan' },
            { title: 'Period', dataIndex: 'period' },
            { title: 'State', dataIndex: 'status', render: (value: string) => <Tag>{value}</Tag> },
            {
              title: 'Action',
              render: (_, item) => (
                <Button
                  onClick={() => {
                    adjustmentForm.resetFields();
                    setSelected(item);
                  }}
                >
                  Inspect & adjust
                </Button>
              ),
            },
          ]}
        />
      </section>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Drawer
        title="Subscription adjustment"
        open={Boolean(selected)}
        onClose={() => setSelected(undefined)}
        size={560}
        styles={{ wrapper: { maxWidth: '100vw' } }}
        destroyOnHidden
      >
        {selected && (
          <>
            <Descriptions
              column={1}
              items={[
                { key: 'id', label: 'Subscription', children: selected.id },
                { key: 'account', label: 'Account', children: selected.user },
                { key: 'plan', label: 'Plan version', children: selected.plan },
                { key: 'period', label: 'Effective period', children: selected.period },
                { key: 'state', label: 'Current state', children: selected.status },
              ]}
            />
            <Form
              form={adjustmentForm}
              key={selected.id}
              layout="vertical"
              style={{ marginTop: 24 }}
              onFinish={(values) => {
                setFeedback(
                  `${String(values.action).replaceAll('_', ' ')} adjustment for ${selected.id} previewed${values.targetStatus ? `: ${values.targetStatus}` : values.targetPlanId ? `: ${plans.find((plan) => plan.id === values.targetPlanId)?.name}` : values.periodStart ? `: ${values.periodStart} through ${values.periodEnd}` : ''}. No subscription or payment record was changed.`,
                );
                setSelected(undefined);
              }}
            >
              <Form.Item
                name="action"
                label="Adjustment type"
                rules={[{ required: true, message: 'Choose an adjustment.' }]}
              >
                <Select
                  options={[
                    { value: 'SET_STATUS', label: 'Set status' },
                    { value: 'SCHEDULE_PLAN', label: 'Schedule plan' },
                    { value: 'CANCEL_SCHEDULED_CHANGE', label: 'Cancel scheduled change' },
                    { value: 'CORRECT_PERIOD', label: 'Correct period' },
                  ]}
                />
              </Form.Item>
              {action === 'SET_STATUS' && (
                <Form.Item
                  name="targetStatus"
                  label="Target status"
                  preserve={false}
                  rules={[{ required: true }]}
                >
                  <Select options={subscriptionStates} />
                </Form.Item>
              )}
              {action === 'SCHEDULE_PLAN' && (
                <Form.Item
                  name="targetPlanId"
                  label="Target plan"
                  preserve={false}
                  rules={[{ required: true }]}
                >
                  <Select
                    options={plans
                      .filter((plan) => plan.active)
                      .map((plan) => ({ value: plan.id, label: plan.name }))}
                  />
                </Form.Item>
              )}
              {action === 'CORRECT_PERIOD' && (
                <>
                  <Form.Item
                    name="periodStart"
                    label="Period start"
                    preserve={false}
                    rules={[{ required: true }]}
                  >
                    <Input type="date" />
                  </Form.Item>
                  <Form.Item
                    name="periodEnd"
                    label="Period end"
                    preserve={false}
                    dependencies={['periodStart']}
                    rules={[
                      { required: true },
                      ({ getFieldValue }) => ({
                        validator(_, value: string) {
                          return !value ||
                            !getFieldValue('periodStart') ||
                            value > getFieldValue('periodStart')
                            ? Promise.resolve()
                            : Promise.reject(new Error('Period end must be after the start.'));
                        },
                      }),
                    ]}
                  >
                    <Input type="date" />
                  </Form.Item>
                </>
              )}
              <Form.Item
                name="reason"
                label="Administrative reason"
                rules={[
                  { required: true, whitespace: true, message: 'Explain the adjustment.' },
                  { max: 2000 },
                ]}
              >
                <Input.TextArea rows={3} maxLength={2000} />
              </Form.Item>
              <Button type="primary" htmlType="submit">
                Preview adjustment
              </Button>
            </Form>
          </>
        )}
      </Drawer>
    </PreviewPage>
  );
}

export function AdminPayments() {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<(typeof demoPayments)[number]>();
  return (
    <PreviewPage
      title="Payment administration"
      description="Inspect transaction state and route uncertain outcomes to reconciliation."
    >
      <AdminCommercialNavigation />
      <div className="preview-toolbar">
        <Input
          aria-label="Search admin payments"
          placeholder="Search payment or plan"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          allowClear
        />
      </div>
      <section className="surface preview-table">
        <Table
          rowKey="id"
          dataSource={demoPayments.filter((item) =>
            `${item.id} ${item.plan}`.toLowerCase().includes(query.trim().toLowerCase()),
          )}
          pagination={false}
          scroll={{ x: 730 }}
          columns={[
            {
              title: 'Payment',
              dataIndex: 'id',
              render: (value: string, item) => (
                <button className="text-button" onClick={() => setSelected(item)}>
                  {value}
                </button>
              ),
            },
            { title: 'Account', render: () => 'Mira Chen' },
            { title: 'Plan', dataIndex: 'plan' },
            { title: 'Amount', dataIndex: 'amount', render: formatVnd },
            { title: 'State', dataIndex: 'status', render: (value: string) => <Tag>{value}</Tag> },
            { title: 'Date', dataIndex: 'date' },
          ]}
        />
      </section>
      <Drawer
        title="Payment inspection"
        open={Boolean(selected)}
        onClose={() => setSelected(undefined)}
        size={520}
        styles={{ wrapper: { maxWidth: '100vw' } }}
      >
        {selected && (
          <div className="page-stack">
            <h2>{selected.id}</h2>
            <Descriptions
              column={1}
              items={[
                { key: 'state', label: 'State', children: selected.status },
                { key: 'amount', label: 'Amount', children: formatVnd(selected.amount) },
                { key: 'reference', label: 'Reference', children: selected.reference },
                { key: 'plan', label: 'Plan', children: selected.plan },
              ]}
            />
            <Alert
              showIcon
              type="info"
              title="Immutable transaction record"
              description="Corrections would be recorded as separate audited effects. This sample record cannot be edited directly."
            />
            <Link to={`/admin/reconciliation?target=${selected.id}`}>
              Open reconciliation preview →
            </Link>
          </div>
        )}
      </Drawer>
    </PreviewPage>
  );
}

export function AdminCredits() {
  const [feedback, setFeedback] = useState('');
  const [proposal, setProposal] = useState<{
    user: string;
    amount: number;
    reason: string;
    reference?: string;
  }>();
  return (
    <PreviewPage
      title="Credit adjustments"
      description="Review a reasoned wallet adjustment without changing historical usage entries."
    >
      <AdminCommercialNavigation />
      <StatGrid
        items={[
          { label: 'Sample wallet', value: '1,420', note: 'Mira Chen · available credits' },
          { label: 'Reserved', value: '80', note: 'Pending sample operation' },
        ]}
      />
      <div className="split-grid">
        <section className="surface panel">
          <h2>Adjustment proposal</h2>
          <Form
            layout="vertical"
            initialValues={{ user: 'Mira Chen' }}
            onValuesChange={() => setFeedback('')}
            onFinish={(values) => setProposal(values)}
          >
            <Form.Item name="user" label="Account" rules={[{ required: true }]}>
              <Select
                options={['Mira Chen', 'Jonas Weber', 'Amara Okafor'].map((value) => ({
                  value,
                  label: value,
                }))}
              />
            </Form.Item>
            <Form.Item
              name="amount"
              label="Credit change"
              extra="Use a positive integer to add credits or a negative integer to deduct."
              rules={[
                { required: true, message: 'Enter a credit change.' },
                {
                  validator(_, value: unknown) {
                    return typeof value === 'number' && Number.isInteger(value) && value !== 0
                      ? Promise.resolve()
                      : Promise.reject(new Error('Use a non-zero whole number.'));
                  },
                },
              ]}
            >
              <InputNumber precision={0} min={-1000000} max={1000000} style={{ width: '100%' }} />
            </Form.Item>
            <Form.Item
              name="reason"
              label="Administrative reason"
              rules={[
                { required: true, whitespace: true, message: 'Explain the wallet adjustment.' },
              ]}
            >
              <Input.TextArea rows={3} maxLength={2000} />
            </Form.Item>
            <Form.Item name="reference" label="External reference (optional)">
              <Input maxLength={255} />
            </Form.Item>
            <Button type="primary" htmlType="submit">
              Review adjustment preview
            </Button>
          </Form>
        </section>
        <aside className="surface panel">
          <h2>Preserve the usage trail</h2>
          <p className="muted">
            A credit adjustment creates a new ledger entry with an actor, reason, and reference. It
            does not rewrite a payment or past usage.
          </p>
          <Alert
            showIcon
            type="info"
            title="No wallet changes in this preview"
            description="Review the confirmation before returning to the sample wallet."
          />
        </aside>
      </div>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Modal
        title="Confirm credit adjustment preview"
        open={Boolean(proposal)}
        onCancel={() => setProposal(undefined)}
        okText="Preview adjustment"
        onOk={() => {
          setFeedback(
            `${proposal?.amount && proposal.amount > 0 ? '+' : ''}${proposal?.amount} credits for ${proposal?.user} previewed. No wallet or ledger entry was changed.`,
          );
          setProposal(undefined);
        }}
      >
        {proposal && (
          <Descriptions
            column={1}
            items={[
              { key: 'user', label: 'Account', children: proposal.user },
              { key: 'amount', label: 'Credit change', children: proposal.amount },
              { key: 'reason', label: 'Reason', children: proposal.reason },
              { key: 'reference', label: 'Reference', children: proposal.reference || 'None' },
            ]}
          />
        )}
      </Modal>
    </PreviewPage>
  );
}

const cases = [
  {
    id: 'REC-008',
    target: 'PAY-1023',
    type: 'Payment',
    state: 'Uncertain',
    detail: 'Confirmation has not been established from the sample provider record.',
  },
  {
    id: 'REC-007',
    target: 'JOB-1040',
    type: 'Job',
    state: 'Needs review',
    detail: 'Readable document preparation failed. Verify the replacement source before retrying.',
  },
  {
    id: 'REC-006',
    target: 'EXP-001',
    type: 'Export',
    state: 'Failed',
    detail: 'The artifact could not be prepared. No download was made available.',
  },
];

export function Reconciliation() {
  const [params, setParams] = useSearchParams();
  const target = params.get('target');
  const selected = cases.find((item) => item.target === target);
  const setSelected = (item: (typeof cases)[number] | undefined) =>
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (item) next.set('target', item.target);
      else next.delete('target');
      return next;
    });
  const [feedback, setFeedback] = useState('');
  const [history, setHistory] = useState<{ id: string; action: string; reason: string }[]>([]);
  return (
    <PreviewPage
      title="Reconciliation workspace"
      description="Inspect uncertain outcomes and review a recovery action with supporting evidence."
    >
      <AdminCommercialNavigation />
      {target && !selected && (
        <Alert
          showIcon
          type="warning"
          title="Reconciliation case unavailable"
          description={<Button onClick={() => setSelected(undefined)}>Show available cases</Button>}
        />
      )}
      <Alert
        showIcon
        type="warning"
        title="Uncertain outcomes stay explicit"
        description="Missing authoritative evidence does not imply success. Previewing recovery does not resolve a case or repeat a completed effect."
      />
      <Tabs
        items={[
          {
            key: 'cases',
            label: 'Cases to inspect',
            children: (
              <section className="surface preview-table">
                <Table
                  rowKey="id"
                  dataSource={cases}
                  pagination={false}
                  scroll={{ x: 750 }}
                  columns={[
                    { title: 'Case', dataIndex: 'id' },
                    { title: 'Target', dataIndex: 'target' },
                    { title: 'Type', dataIndex: 'type' },
                    {
                      title: 'State',
                      dataIndex: 'state',
                      render: (value: string) => <Tag color="gold">{value}</Tag>,
                    },
                    {
                      title: 'Recovery',
                      render: (_, item) => (
                        <Button onClick={() => setSelected(item)}>Inspect case</Button>
                      ),
                    },
                  ]}
                />
              </section>
            ),
          },
          {
            key: 'history',
            label: 'Preview activity',
            children: (
              <section className="surface panel">
                {history.length ? (
                  history.map((item) => (
                    <div className="summary-line" key={item.id}>
                      <strong>{item.action}</strong>
                      <span className="muted small">{item.reason} · Admin preview</span>
                    </div>
                  ))
                ) : (
                  <p className="muted">No recovery action has been previewed.</p>
                )}
              </section>
            ),
          },
        ]}
      />
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Drawer
        title="Inspect reconciliation case"
        open={Boolean(selected)}
        onClose={() => setSelected(undefined)}
        size={600}
        styles={{ wrapper: { maxWidth: '100vw' } }}
        destroyOnHidden
      >
        {selected && (
          <>
            <h2>
              {selected.id} · {selected.target}
            </h2>
            <Alert showIcon type="warning" title={selected.state} description={selected.detail} />
            <Form
              key={selected.id}
              layout="vertical"
              style={{ marginTop: 24 }}
              initialValues={{ action: 'Recheck authoritative state' }}
              onFinish={(values: { action: string; reason: string }) => {
                setHistory((current) => [
                  {
                    id: crypto.randomUUID(),
                    action: `${selected.target} · ${values.action}`,
                    reason: values.reason,
                  },
                  ...current,
                ]);
                setFeedback(
                  `Recovery action for ${selected.target} previewed. The case remains ${selected.state.toLowerCase()}; no payment, job, export, or credit state was changed.`,
                );
                setSelected(undefined);
              }}
            >
              <Form.Item
                name="action"
                label="Proposed recovery action"
                rules={[{ required: true }]}
              >
                <Select
                  options={[
                    'Recheck authoritative state',
                    'Retry',
                    'Reapply verified result',
                    'Release reservation',
                    'Mark failed',
                    'Keep uncertain',
                  ].map((value) => ({ value, label: value }))}
                />
              </Form.Item>
              <Form.Item
                name="evidence"
                label="Evidence reference"
                rules={[
                  {
                    required: true,
                    whitespace: true,
                    message: 'Add the evidence supporting the proposed action.',
                  },
                ]}
              >
                <Input
                  maxLength={1000}
                  placeholder="Reference an inspected event or source record"
                />
              </Form.Item>
              <Form.Item
                name="reason"
                label="Administrative reason"
                rules={[
                  { required: true, whitespace: true, message: 'Explain the proposed recovery.' },
                ]}
              >
                <Input.TextArea rows={4} maxLength={2000} />
              </Form.Item>
              <Button type="primary" htmlType="submit">
                Preview recovery action
              </Button>
            </Form>
          </>
        )}
      </Drawer>
    </PreviewPage>
  );
}
