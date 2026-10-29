import { useState } from 'react';
import { Link, NavLink, useSearchParams, useNavigate } from 'react-router-dom';
import {
  Alert,
  Button,
  Descriptions,
  Drawer,
  Empty,
  Form,
  Input,
  Modal,
  Progress,
  Select,
  Space,
  Steps,
  Table,
  Tag,
} from 'antd';
import { CheckOutlined } from '@ant-design/icons';
import { PreviewFeedback, PreviewPage, StatGrid } from '@/shared/components/PreviewPage';
import { demoLedger, demoPayments, demoPlans, formatVnd } from '@/entities/billing/demo';
import {
  usePreviewBilling,
  planFeatures,
  planPeriod,
  subscriptionStates,
  changeTiming,
  canChangeSubscription,
  type SubscriptionStatus,
} from '@/entities/billing';

function BillingNavigation() {
  return (
    <nav className="section-links" aria-label="Billing sections">
      <NavLink to="/billing/plans">Plans</NavLink>
      <NavLink to="/billing/subscription">Subscription</NavLink>
      <NavLink to="/billing/credits">AI credits</NavLink>
      <NavLink to="/billing/payments">Payments</NavLink>
    </nav>
  );
}

export function Plans() {
  const { plans } = usePreviewBilling();
  return (
    <PreviewPage
      title="Plans for your research"
      description="Choose the space and resources your research needs."
    >
      <BillingNavigation />
      <Alert
        showIcon
        type="info"
        title="Illustrative plans and prices"
        description="These fictional offers are for interface review. No purchase or charge is available."
      />
      <div className="card-grid">
        {plans
          .filter((plan) => plan.active)
          .map((plan) => (
            <article
              key={plan.id}
              className={`surface panel project-card ${plan.id === 'research' ? 'featured-plan' : ''}`}
            >
              <div>
                <Tag color={plan.id === 'research' ? 'green' : 'default'}>
                  {plan.id === 'research' && plan.version === 1
                    ? 'Current sample plan'
                    : `${plan.period.toLowerCase()} plan · v${plan.version}`}
                </Tag>
                <h2 style={{ marginTop: 18 }}>{plan.name}</h2>
                <p>
                  {demoPlans.find((item) => item.id === plan.id)?.description ??
                    'A sample offer for your research.'}
                </p>
                <div className="price">
                  {plan.price ? new Intl.NumberFormat('en-US').format(plan.price) : 'Free'}
                  <small>{plan.price ? ` VND / ${planPeriod(plan.period)}` : ' sample tier'}</small>
                </div>
                <ul className="feature-list">
                  {planFeatures(plan).map((feature) => (
                    <li key={feature}>{feature}</li>
                  ))}
                </ul>
              </div>
              <Link className="plan-preview-link" to={`/billing/checkout?plan=${plan.id}`}>
                Preview {plan.name} plan
              </Link>
            </article>
          ))}
      </div>
      {!plans.some((plan) => plan.active) && (
        <Empty description="No sample offers are available. Your existing subscription is retained." />
      )}
      <section className="surface panel">
        <h2>Your project owner funds shared research</h2>
        <p className="muted">
          Project operations use the owner’s eligible resources and credit wallet. Your account plan
          does not grant membership in someone else’s project.
        </p>
        <Link to="/billing/credits">Inspect sample credit usage →</Link>
      </section>
    </PreviewPage>
  );
}

export function Checkout() {
  const [params] = useSearchParams();
  const { plans } = usePreviewBilling();
  const planId = params.get('plan') ?? 'research';
  const plan = plans.find((item) => item.id === planId);
  return <CheckoutPreview key={`${planId}:${plan?.version}:${plan?.active}`} planId={planId} />;
}

function CheckoutPreview({ planId }: { planId: string }) {
  const { plans } = usePreviewBilling();
  const plan = plans.find((item) => item.id === planId && item.active);
  const [state, setState] = useState('Review');
  if (!plan)
    return (
      <PreviewPage title="Plan unavailable" description="Choose an available sample plan.">
        <Empty description="The selected plan was not found" />
        <Link to="/billing/plans">Back to plans</Link>
      </PreviewPage>
    );
  return (
    <PreviewPage
      title="Checkout preview"
      description="Review the selected plan and inspect the payment states."
    >
      <BillingNavigation />
      <Steps
        size="small"
        current={state === 'Review' ? 0 : state === 'Confirmed' ? 2 : 1}
        status={state === 'Failed' ? 'error' : 'process'}
        items={[
          { title: 'Review plan' },
          { title: 'Payment confirmation' },
          { title: 'Activation' },
        ]}
      />
      <div className="split-grid">
        <section className="surface panel">
          <span className="eyebrow">YOUR SELECTION</span>
          <h2 style={{ marginTop: 12 }}>{plan.name}</h2>
          <p className="muted">
            Offer version {plan.version} · {plan.period.toLowerCase()}
          </p>
          <ul className="feature-list">
            {planFeatures(plan).map((feature) => (
              <li key={feature}>
                <CheckOutlined /> {feature}
              </li>
            ))}
          </ul>
          {state === 'Review' ? (
            <>
              <Alert
                showIcon
                type="info"
                title="No payment will be made"
                description="This preview demonstrates a checkout without contacting a payment provider."
              />
              <Button type="primary" style={{ marginTop: 20 }} onClick={() => setState('Pending')}>
                Preview checkout
              </Button>
            </>
          ) : (
            <div className="page-stack">
              <Alert
                showIcon
                type={state === 'Confirmed' ? 'info' : state === 'Pending' ? 'warning' : 'error'}
                title={
                  state === 'Confirmed'
                    ? 'Confirmed payment state preview'
                    : state === 'Pending'
                      ? 'Waiting for confirmation'
                      : state === 'Cancelled'
                        ? 'Checkout cancelled'
                        : 'Payment could not be completed'
                }
                description={
                  state === 'Confirmed'
                    ? 'A verified payment would activate the subscription once. No subscription or credits have changed in this demo.'
                    : state === 'Pending'
                      ? 'A pending payment does not activate a plan. Inspect a sample outcome below.'
                      : 'Your current sample subscription remains available. You can return to review and try another preview.'
                }
              />
              <Space wrap>
                <Button onClick={() => setState('Confirmed')}>Show confirmed state</Button>
                <Button onClick={() => setState('Cancelled')}>Show cancelled state</Button>
                <Button onClick={() => setState('Failed')}>Show failed state</Button>
                <Button onClick={() => setState('Review')}>Back to review</Button>
              </Space>
            </div>
          )}
        </section>
        <aside className="surface panel">
          <h2>Order summary</h2>
          <div className="summary-line">
            <span>Plan</span>
            <strong>{plan.name}</strong>
          </div>
          <div className="summary-line">
            <span>Billing period</span>
            <span>One {planPeriod(plan.period)}</span>
          </div>
          <div className="summary-line">
            <span>Sample total</span>
            <strong>{formatVnd(plan.price)}</strong>
          </div>
          <p className="muted small" style={{ marginTop: 20 }}>
            Fictional amount · No charge
          </p>
          <Link to="/billing/plans">Compare plans</Link>
        </aside>
      </div>
    </PreviewPage>
  );
}

export function Subscription() {
  const { plans } = usePreviewBilling();
  const changePlans = plans.filter(
    (plan) => plan.active && (plan.id !== 'research' || plan.version !== 1),
  );
  const [state, setState] = useState<SubscriptionStatus>('ACTIVE');
  const [action, setAction] = useState<'cancel' | 'change'>();
  const [feedback, setFeedback] = useState('');
  const [form] = Form.useForm<{
    plan: string;
    reason?: string;
    effectiveWhen: string;
    atPeriodEnd: boolean;
  }>();
  const navigate = useNavigate();
  const stateLabel = subscriptionStates.find((item) => item.value === state)?.label;
  return (
    <PreviewPage
      title="Your subscription"
      description="Understand your plan, resource limits, and upcoming changes."
    >
      <BillingNavigation />
      <div className="preview-toolbar">
        <span className="muted small">Subscription preview state</span>
        <Select
          aria-label="Subscription preview state"
          value={state}
          onChange={(value) => {
            setState(value);
            setFeedback('');
            setAction(undefined);
          }}
          options={subscriptionStates}
        />
      </div>
      <div className="split-grid">
        <section className="surface panel">
          <div className="panel-header">
            <div>
              <span className="eyebrow">CURRENT SAMPLE PLAN</span>
              <h2>Research</h2>
            </div>
            <Tag color={state === 'ACTIVE' ? 'green' : 'gold'}>{stateLabel}</Tag>
          </div>
          <div className="price">
            199,000<small> VND / month · fictional price</small>
          </div>
          <Descriptions
            column={1}
            items={[
              { key: 'period', label: 'Sample period', children: '24 Oct – 23 Nov 2026' },
              { key: 'version', label: 'Plan version', children: 'Research · version 1' },
              { key: 'credits', label: 'Credit allocation', children: '2,000 sample credits' },
            ]}
          />
          <Space wrap style={{ marginTop: 24 }}>
            <Button
              type="primary"
              disabled={!canChangeSubscription(state) || !changePlans.length}
              onClick={() => {
                form.resetFields();
                form.setFieldsValue({
                  plan: changePlans.find((plan) => plan.id === 'team')?.id ?? changePlans[0]?.id,
                  effectiveWhen: 'NEXT_PERIOD',
                });
                setAction('change');
              }}
            >
              Preview plan change
            </Button>
            <Button
              disabled={!canChangeSubscription(state) && state !== 'CANCEL_AT_PERIOD_END'}
              onClick={() => {
                form.resetFields();
                form.setFieldsValue({ atPeriodEnd: state !== 'CANCEL_AT_PERIOD_END' });
                setAction('cancel');
              }}
            >
              Preview cancellation
            </Button>
          </Space>
          {state !== 'ACTIVE' && (
            <Alert
              style={{ marginTop: 20 }}
              showIcon
              type="warning"
              title={`${stateLabel} subscription example`}
              description="Resource access would follow the subscription’s effective entitlement. Existing research history is retained."
            />
          )}
        </section>
        <aside className="surface panel">
          <h2>Sample resource usage</h2>
          {[
            { label: 'Active projects', used: 2, limit: 5 },
            { label: 'Papers in current project', used: 5, limit: 200 },
            { label: 'Project members', used: 3, limit: 5 },
          ].map((item) => (
            <div key={item.label} style={{ marginBottom: 20 }}>
              <div className="summary-line">
                <span>{item.label}</span>
                <strong>
                  {item.used} / {item.limit}
                </strong>
              </div>
              <Progress percent={(item.used / item.limit) * 100} showInfo={false} />
            </div>
          ))}
          <Link to="/billing/credits">Inspect credit wallet →</Link>
        </aside>
      </div>
      {feedback && <PreviewFeedback>{feedback}</PreviewFeedback>}
      <Modal
        title={action === 'cancel' ? 'Preview subscription cancellation' : 'Preview a plan change'}
        open={Boolean(action)}
        onCancel={() => setAction(undefined)}
        onOk={() => form.submit()}
        okText="Preview request"
        destroyOnHidden
      >
        <p className="muted">
          Review the proposed request. Your subscription will remain unchanged.
        </p>
        <Form
          form={form}
          layout="vertical"
          onFinish={(values) => {
            if (action === 'change' && !canChangeSubscription(state)) return;
            if (action === 'change' && values.effectiveWhen === 'IMMEDIATELY') {
              setAction(undefined);
              navigate(`/billing/checkout?plan=${encodeURIComponent(values.plan)}`);
              return;
            }
            setFeedback(
              action === 'cancel'
                ? `Cancellation ${values.atPeriodEnd ? 'at the end of the current period' : 'immediately'} previewed. No subscription was cancelled.`
                : `Plan change to ${plans.find((plan) => plan.id === values.plan)?.name} for the next billing period previewed. No payment or entitlement was changed.`,
            );
            setAction(undefined);
          }}
        >
          {action === 'change' && (
            <>
              <Form.Item label="New plan" name="plan" rules={[{ required: true }]}>
                <Select
                  options={changePlans.map((plan) => ({ value: plan.id, label: plan.name }))}
                />
              </Form.Item>
              <Form.Item
                label="Change takes effect"
                name="effectiveWhen"
                rules={[{ required: true }]}
              >
                <Select options={changeTiming} />
              </Form.Item>
              <Alert
                type="info"
                showIcon
                title="Immediate changes require checkout confirmation"
                description="The checkout preview does not activate a plan or charge your account."
              />
            </>
          )}
          {action === 'cancel' && (
            <Form.Item
              label="Cancellation takes effect"
              name="atPeriodEnd"
              rules={[{ required: true }]}
            >
              <Select
                options={[
                  {
                    value: true,
                    label: 'At the end of the current period',
                    disabled: state === 'CANCEL_AT_PERIOD_END',
                  },
                  { value: false, label: 'Immediately' },
                ]}
              />
            </Form.Item>
          )}
          {action === 'cancel' && (
            <Form.Item label="Reason (optional)" name="reason" rules={[{ max: 500 }]}>
              <Input.TextArea rows={3} maxLength={500} />
            </Form.Item>
          )}
        </Form>
      </Modal>
    </PreviewPage>
  );
}

export function Credits() {
  const [type, setType] = useState('All');
  const [selected, setSelected] = useState<(typeof demoLedger)[number]>();
  return (
    <PreviewPage
      title="AI credits & usage"
      description="Follow the resources used by your research operations."
    >
      <BillingNavigation />
      <StatGrid
        items={[
          { label: 'Available', value: '1,420', note: 'Sample credits ready to use' },
          { label: 'Reserved', value: '80', note: 'Held for an in-progress operation' },
          { label: 'Settled usage', value: '500', note: 'Fictional billing period' },
        ]}
      />
      <Alert
        showIcon
        type="info"
        title="How shared usage works"
        description="Project operations draw from the owner’s wallet. Credits may be reserved before work, settled after completion, or released when unused."
      />
      <section className="surface preview-table">
        <div className="table-toolbar">
          <h2 style={{ margin: 0 }}>Usage history</h2>
          <Select
            aria-label="Credit entry type"
            value={type}
            onChange={setType}
            style={{ width: 160 }}
            options={['All', 'Settlement', 'Reservation', 'Release', 'Grant'].map((value) => ({
              value,
              label: value,
            }))}
          />
        </div>
        <Table
          rowKey="id"
          dataSource={demoLedger.filter((item) => type === 'All' || item.type === type)}
          pagination={{ pageSize: 5 }}
          scroll={{ x: 780 }}
          columns={[
            {
              title: 'Operation',
              dataIndex: 'action',
              render: (value: string, item) => (
                <>
                  <button className="text-button record-title" onClick={() => setSelected(item)}>
                    {value}
                  </button>
                  <span className="record-subtitle">
                    {item.project} · {item.date}
                  </span>
                </>
              ),
            },
            { title: 'Entry', dataIndex: 'type' },
            {
              title: 'Credit change',
              dataIndex: 'amount',
              render: (value: number) => (
                <span style={{ color: value > 0 ? 'var(--accent)' : undefined }}>
                  {value > 0 ? '+' : ''}
                  {value}
                </span>
              ),
            },
            { title: 'Status', dataIndex: 'status', render: (value: string) => <Tag>{value}</Tag> },
          ]}
        />
      </section>
      <Drawer
        title="Usage details"
        open={Boolean(selected)}
        onClose={() => setSelected(undefined)}
        size={480}
        styles={{ wrapper: { maxWidth: '100vw' } }}
      >
        {selected && (
          <>
            <h2>{selected.action}</h2>
            <Descriptions
              column={1}
              items={[
                { key: 'id', label: 'Entry', children: selected.id },
                { key: 'project', label: 'Project', children: selected.project },
                { key: 'status', label: 'State', children: selected.status },
                { key: 'reserved', label: 'Reserved', children: selected.reserved },
                { key: 'released', label: 'Released', children: selected.released },
                { key: 'change', label: 'Entry change', children: selected.amount },
              ]}
            />
            <p className="muted small">
              Fictional ledger entry. No credit operation was performed.
            </p>
          </>
        )}
      </Drawer>
    </PreviewPage>
  );
}

export function Payments() {
  const [status, setStatus] = useState('All');
  const [selected, setSelected] = useState<(typeof demoPayments)[number]>();
  return (
    <PreviewPage
      title="Payment history"
      description="Inspect checkout progress and confirmed sample transactions."
    >
      <BillingNavigation />
      <section className="surface preview-table">
        <div className="table-toolbar">
          <h2 style={{ margin: 0 }}>Sample payments</h2>
          <Select
            aria-label="Payment status"
            value={status}
            onChange={setStatus}
            style={{ width: 160 }}
            options={['All', 'Confirmed', 'Pending', 'Cancelled'].map((value) => ({
              value,
              label: value,
            }))}
          />
        </div>
        <Table
          rowKey="id"
          dataSource={demoPayments.filter((item) => status === 'All' || item.status === status)}
          pagination={false}
          scroll={{ x: 680 }}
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
            { title: 'Plan', dataIndex: 'plan' },
            { title: 'Amount', dataIndex: 'amount', render: formatVnd },
            { title: 'Date', dataIndex: 'date' },
            {
              title: 'Status',
              dataIndex: 'status',
              render: (value: string) => (
                <Tag
                  color={value === 'Confirmed' ? 'green' : value === 'Pending' ? 'gold' : 'default'}
                >
                  {value}
                </Tag>
              ),
            },
          ]}
        />
      </section>
      <Drawer
        title="Payment details"
        open={Boolean(selected)}
        onClose={() => setSelected(undefined)}
        size={480}
        styles={{ wrapper: { maxWidth: '100vw' } }}
      >
        {selected && (
          <>
            <h2>{selected.id}</h2>
            <Descriptions
              column={1}
              items={[
                { key: 'plan', label: 'Plan', children: selected.plan },
                { key: 'amount', label: 'Amount', children: formatVnd(selected.amount) },
                { key: 'status', label: 'Status', children: selected.status },
                { key: 'reference', label: 'Reference', children: selected.reference },
              ]}
            />
            <Alert
              showIcon
              type={selected.status === 'Pending' ? 'warning' : 'info'}
              title={
                selected.status === 'Confirmed'
                  ? 'Confirmed sample record'
                  : 'Plan activation is not confirmed'
              }
              description="This is a fictional transaction for design review. No payment was made."
            />
          </>
        )}
      </Drawer>
    </PreviewPage>
  );
}
