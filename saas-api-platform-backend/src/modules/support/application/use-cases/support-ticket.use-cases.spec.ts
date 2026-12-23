import { NotFoundException } from '@nestjs/common';
import { MemberRole, UserRole } from '@prisma/client';
import { AuthUser } from '../../../../shared/auth/auth-user';
import { NotifierService } from '../../../../shared/realtime/notifier.service';
import { SupportTicketEntity, TICKET_STATUSES } from '../../domain/support-ticket.entity';
import { SupportTicketResponse } from '../../presentation/http/dto/support-ticket.responses';
import {
  SupportTicketRepositoryPort,
  TicketNotice,
  TicketScope,
} from '../ports/support-ticket.repository.port';
import {
  AddTicketCommentUseCase,
  CreateSupportTicketUseCase,
  ListSupportTicketsUseCase,
  TransitionTicketStatusUseCase,
} from './support-ticket.use-cases';

const MINUTE = 60_000;
const T0 = new Date('2026-12-01T08:00:00Z');

const person = (userId: string, orgId: string, orgRole: MemberRole, role: UserRole = 'USER') =>
  ({ userId, email: `${userId}@test`, role, orgId, orgRole }) satisfies AuthUser;
const customer = person('customer', 'acme', 'DEVELOPER');
const colleague = person('colleague', 'acme', 'DEVELOPER');
const owner = person('owner', 'acme', 'OWNER');
const stranger = person('stranger', 'globex', 'OWNER');
const staff = person('staff', 'platform', 'OWNER', 'ADMIN');

/** In-memory adapter for the repository port: the use cases never know the difference. */
function inMemoryRepo() {
  const tickets = new Map<string, SupportTicketEntity>();
  const notices: TicketNotice[] = [];
  const audit: string[] = [];
  const within = (scope: TicketScope) => (ticket: SupportTicketEntity) =>
    scope === 'ALL' ||
    (ticket.organizationId === scope.organizationId &&
      (!scope.userId || ticket.userId === scope.userId));
  const repo: SupportTicketRepositoryPort = {
    create: (record) => {
      const ticket: SupportTicketEntity = {
        ...record,
        id: `t-${tickets.size + 1}`,
        status: 'OPEN',
        assigneeEmail: null,
        firstRespondedAt: null,
        resolvedAt: null,
        waitingSince: null,
        slaBreached: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      tickets.set(ticket.id, ticket);
      return Promise.resolve({ ticket, notified: ['staff'] });
    },
    change: async (id, scope, _actor, decide) => {
      const before = tickets.get(id);
      if (!before || !within(scope)(before)) return null;
      const change = decide(before);
      const ticket = { ...before, ...change.patch };
      tickets.set(id, ticket);
      notices.push(...(change.notices ?? []));
      if (change.audit) audit.push(change.audit.description);
      const comment = change.comment
        ? { ...change.comment, id: 'c-1', ticketId: id, createdAt: new Date() }
        : null;
      return { ticket, comment, notified: (change.notices ?? []).map(({ to }) => to) };
    },
    findPaginated: ({ scope, status }) => {
      const items = [...tickets.values()]
        .filter(within(scope))
        .filter((ticket) => !status || ticket.status === status);
      return Promise.resolve({ items, total: items.length });
    },
    getSummaryByStatus: (scope) =>
      Promise.resolve(
        Object.fromEntries(
          TICKET_STATUSES.map((status) => [
            status,
            [...tickets.values()].filter(within(scope)).filter((x) => x.status === status).length,
          ]),
        ),
      ),
    isStaff: (email) => Promise.resolve(email === staff.email || email === 'second@test'),
  };
  return { repo, tickets, notices, audit };
}

function setup() {
  const memory = inMemoryRepo();
  const announce = jest.fn();
  const notifier = { announce } as unknown as NotifierService;
  const create = new CreateSupportTicketUseCase(memory.repo, notifier);
  const transition = new TransitionTicketStatusUseCase(memory.repo, notifier);
  const comment = new AddTicketCommentUseCase(memory.repo, notifier);
  const list = new ListSupportTicketsUseCase(memory.repo);
  return {
    ...memory,
    announce,
    create,
    transition,
    comment,
    /** Tickets as the reader gets them. */
    read: async (user: AuthUser) => {
      const { items } = await list.execute(user, { page: 0, size: 10 });
      return items.map((item) => SupportTicketResponse.of(item, user === staff));
    },
    list,
    open: (user: AuthUser = customer, priority: 'LOW' | 'HIGH' | 'URGENT' = 'HIGH') =>
      create.execute(user, { title: 't', description: 'd', priority }),
    move: (ticketId: string, nextStatus: SupportTicketEntity['status'], assigneeEmail?: string) =>
      transition.execute(staff, { ticketId, nextStatus, assigneeEmail }),
    say: (user: AuthUser, ticketId: string, isInternal = false) =>
      comment.execute(user, { ticketId, body: ' hi ', isInternal }),
  };
}

const after = (minutes: number) => new Date(T0.getTime() + minutes * MINUTE);

describe('support ticket use cases', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(T0);
  });
  afterEach(() => jest.useRealTimers());

  describe('opening a ticket', () => {
    it('derives SLA deadlines from the priority and normalizes the input', async () => {
      const { create, announce } = setup();
      const ticket = await create.execute(customer, {
        title: '  Gateway 502  ',
        description: ' upstream down ',
        category: 'billing',
        priority: 'URGENT',
      });
      expect(ticket).toMatchObject({
        title: 'Gateway 502',
        description: 'upstream down',
        category: 'BILLING',
        status: 'OPEN',
        organizationId: 'acme',
        slaResponseDueAt: after(15),
        slaResolutionDueAt: after(120),
      });
      expect(announce).toHaveBeenCalledWith(
        ['customer', 'staff'],
        expect.objectContaining({ event: 'ticket:created' }),
      );
    });

    it('defaults to MEDIUM priority and the API_GATEWAY category', async () => {
      const ticket = await setup().create.execute(customer, { title: 't', description: 'd' });
      expect(ticket).toMatchObject({ priority: 'MEDIUM', category: 'API_GATEWAY' });
    });

    it('takes the year of the code from UTC, not from where the server stands', async () => {
      jest.setSystemTime(new Date('2026-12-31T23:30:00Z'));
      expect((await setup().open()).code).toMatch(/^ITSM-2026-\d{10}$/);
      jest.setSystemTime(new Date('2027-01-01T00:30:00Z'));
      expect((await setup().open()).code).toMatch(/^ITSM-2027-\d{10}$/);
    });
  });

  describe('who sees a ticket', () => {
    it('is its author, those who run the organization, and support', async () => {
      const { open, read } = setup();
      await open(customer);
      const seen = async (user: AuthUser) => (await read(user)).length;
      expect(await seen(customer)).toBe(1);
      expect(await seen(owner)).toBe(1);
      expect(await seen(staff)).toBe(1);
      expect(await seen(colleague)).toBe(0);
      expect(await seen(stranger)).toBe(0);
      // The author working in another organization sees that one's tickets.
      expect(await seen({ ...customer, orgId: 'globex' })).toBe(0);
    });

    it('is also who may answer on it', async () => {
      const { open, say } = setup();
      const { id } = await open(customer);
      await expect(say(owner, id)).resolves.toMatchObject({ body: 'hi' });
      await expect(say(colleague, id)).rejects.toBeInstanceOf(NotFoundException);
      await expect(say(stranger, id)).rejects.toBeInstanceOf(NotFoundException);
      await expect(say(staff, 'nope')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('counts only those tickets in the summary, and asks for notes only for staff', async () => {
      const { open, list, repo } = setup();
      await open(customer);
      await open(stranger);
      const find = jest.spyOn(repo, 'findPaginated');
      const page = { page: 0, size: 10 };
      expect((await list.execute(customer, page)).summary.OPEN).toBe(1);
      expect((await list.execute(staff, page)).summary.OPEN).toBe(2);
      expect(find.mock.calls.map(([filter]) => filter.includeInternalNotes)).toEqual([false, true]);
    });

    it('shows a customer that support answered, not the address of who did', async () => {
      const comment = { id: 'c', ticketId: 't', body: 'x', isInternal: false, createdAt: T0 };
      const { open } = setup();
      const ticket = {
        ...(await open()),
        assigneeEmail: staff.email,
        comments: [
          { ...comment, authorEmail: staff.email, authorRole: 'ADMIN' },
          { ...comment, authorEmail: customer.email, authorRole: 'USER' },
        ],
      };
      const authors = (forStaff: boolean) =>
        SupportTicketResponse.of(ticket, forStaff).comments.map((c) => [
          c.fromStaff,
          c.authorEmail,
        ]);
      expect(authors(false)).toEqual([
        [true, null],
        [false, customer.email],
      ]);
      expect(authors(true)[0]).toEqual([true, staff.email]);
      expect(SupportTicketResponse.of(ticket, false).assigneeEmail).toBeNull();
      expect(SupportTicketResponse.of(ticket, true).assigneeEmail).toBe(staff.email);
    });
  });

  describe('moving a ticket', () => {
    it('records the first response, keeps the assignee and tells the customer', async () => {
      const { open, move, notices, audit, announce } = setup();
      const { id } = await open();
      announce.mockClear();
      jest.setSystemTime(after(10));
      const updated = await move(id, 'IN_PROGRESS');
      expect(updated).toMatchObject({
        firstRespondedAt: after(10),
        assigneeEmail: staff.email,
        slaBreached: false,
      });
      expect(notices).toEqual([{ to: 'CUSTOMER', key: 'ticket_in_progress' }]);
      expect(audit).toEqual(['OPEN -> IN_PROGRESS']);
      expect(announce.mock.calls[0][0]).toContain('customer');
    });

    it('hands it to another administrator without telling the customer', async () => {
      const { open, move, notices, audit } = setup();
      const { id } = await open();
      await move(id, 'IN_PROGRESS');
      notices.length = audit.length = 0;
      const moved = await move(id, 'IN_PROGRESS', 'second@test');
      expect(moved.assigneeEmail).toBe('second@test');
      expect([notices, audit]).toEqual([[], []]);
      await expect(move(id, 'IN_PROGRESS', customer.email)).rejects.toMatchObject({
        response: { code: 'TICKET_ASSIGNEE_NOT_STAFF' },
      });
      // Moving it on later leaves it with whom it was given to.
      expect((await move(id, 'RESOLVED')).assigneeEmail).toBe('second@test');
    });

    it('flags an answer after the response deadline and a solution after its own', async () => {
      const late = setup();
      const first = await late.open(customer, 'URGENT');
      jest.setSystemTime(after(20)); // the response SLA is 15 minutes
      expect((await late.move(first.id, 'IN_PROGRESS')).slaBreached).toBe(true);

      jest.setSystemTime(T0);
      const slow = setup();
      const second = await slow.open(customer, 'URGENT');
      jest.setSystemTime(after(5));
      expect((await slow.move(second.id, 'IN_PROGRESS')).slaBreached).toBe(false);
      jest.setSystemTime(after(180)); // the resolution SLA is 2 hours
      expect((await slow.move(second.id, 'RESOLVED')).slaBreached).toBe(true);
    });

    it('does not count the time the customer took to answer', async () => {
      const { open, move, say, read, tickets } = setup();
      const { id } = await open(customer, 'URGENT'); // solved within 2 hours
      jest.setSystemTime(after(10));
      await move(id, 'WAITING_CUSTOMER');
      jest.setSystemTime(after(600));
      expect((await read(staff))[0].slaBreached).toBe(false);
      await say(customer, id);
      expect(tickets.get(id)).toMatchObject({
        status: 'IN_PROGRESS',
        waitingSince: null,
        slaResolutionDueAt: after(120 + 590),
        slaBreached: false,
      });
    });

    it('keeps the resolution time on closing; reopening clears it and starts a new deadline', async () => {
      const { open, move } = setup();
      const { id } = await open(customer, 'URGENT');
      jest.setSystemTime(after(10));
      const resolved = await move(id, 'RESOLVED');
      jest.setSystemTime(after(5000));
      const closed = await move(id, 'CLOSED');
      expect(closed.resolvedAt).toEqual(resolved.resolvedAt);
      expect(closed.slaBreached).toBe(false);
      const reopened = await move(id, 'OPEN');
      expect(reopened).toMatchObject({
        resolvedAt: null,
        slaResolutionDueAt: after(5120),
        slaBreached: false,
      });
    });

    it('rejects a move the workflow does not allow, naming both in words', async () => {
      const { open, move } = setup();
      const { id } = await open();
      await move(id, 'CLOSED');
      const error = await move(id, 'IN_PROGRESS').catch((e) => e.getResponse());
      expect(error.code).toBe('TICKET_INVALID_TRANSITION');
      expect(JSON.stringify(error)).not.toMatch(/CLOSED|IN_PROGRESS/);
      await expect(move('nope', 'CLOSED')).rejects.toBeInstanceOf(NotFoundException);
    });

    it('offers staff the moves that are allowed and customers none', async () => {
      const { open, move, read } = setup();
      const { id } = await open();
      await move(id, 'CLOSED');
      expect((await read(staff))[0].nextStatuses).toEqual(['OPEN']);
      expect((await read(customer))[0].nextStatuses).toEqual([]);
    });
  });

  describe('comments', () => {
    it('tells the customer about an answer of support, but nobody about an internal note', async () => {
      const { open, say, notices, announce } = setup();
      const { id } = await open();
      announce.mockClear();
      await say(staff, id, true);
      expect(announce).toHaveBeenCalledWith([], expect.anything());
      await say(staff, id);
      expect(notices).toEqual([{ to: 'CUSTOMER', key: 'ticket_reply' }]);
      expect(announce).toHaveBeenCalledWith(
        ['CUSTOMER'],
        expect.objectContaining({ event: 'ticket:replied' }),
      );
    });

    it('tells support when the customer writes', async () => {
      const { open, say, notices } = setup();
      const { id } = await open();
      await say(customer, id);
      expect(notices).toEqual([{ to: 'STAFF', key: 'ticket_customer_reply' }]);
    });

    it('never lets a customer post an internal note', async () => {
      const { open, say } = setup();
      const { id } = await open();
      expect(await say(customer, id, true)).toMatchObject({ body: 'hi', isInternal: false });
      expect(await say(staff, id, true)).toMatchObject({ isInternal: true });
    });

    it.each([
      ['OPEN', 'OPEN'],
      ['IN_PROGRESS', 'IN_PROGRESS'],
      ['WAITING_CUSTOMER', 'IN_PROGRESS'],
      ['RESOLVED', 'IN_PROGRESS'],
      ['CLOSED', 'OPEN'],
    ] as const)('of the customer on a %s ticket leaves it %s', async (from, to) => {
      const { open, move, say, tickets, audit } = setup();
      const { id } = await open();
      await move(id, from);
      audit.length = 0;
      await say(customer, id);
      expect(tickets.get(id)).toMatchObject({ status: to, resolvedAt: null, waitingSince: null });
      expect(audit).toEqual(from === to ? [] : [`${from} -> ${to}`]);
    });

    it('of support leave the status alone', async () => {
      const { open, move, say, tickets } = setup();
      const { id } = await open();
      await move(id, 'RESOLVED');
      await say(staff, id);
      expect(tickets.get(id)!.status).toBe('RESOLVED');
    });

    it('counts the first public answer of staff as the response, not a note', async () => {
      const { open, say, tickets, read } = setup();
      const { id } = await open(customer, 'URGENT');
      await say(staff, id, true);
      await say(customer, id);
      expect(tickets.get(id)!.firstRespondedAt).toBeNull();
      await say(staff, id);
      expect(tickets.get(id)).toMatchObject({ firstRespondedAt: T0, assigneeEmail: staff.email });
      jest.setSystemTime(after(60)); // past the response deadline
      await say(staff, id);
      expect(tickets.get(id)!.firstRespondedAt).toEqual(T0);
      expect((await read(staff))[0].slaBreached).toBe(false);
    });

    it('of an administrator on their own ticket is a question, not an answer', async () => {
      const { open, say, tickets, notices } = setup();
      const { id } = await open(staff);
      await say(staff, id);
      expect(tickets.get(id)!.firstRespondedAt).toBeNull();
      expect(notices).toEqual([{ to: 'STAFF', key: 'ticket_customer_reply' }]);
    });
  });

  it('shows a ticket nobody answered as late once its deadline has passed', async () => {
    const { open, read } = setup();
    await open(customer, 'URGENT');
    expect((await read(customer))[0].slaBreached).toBe(false);
    jest.setSystemTime(after(16));
    expect((await read(customer))[0].slaBreached).toBe(true);
  });
});
