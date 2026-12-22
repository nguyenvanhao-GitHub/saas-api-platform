import { NotFoundException } from '@nestjs/common';
import { AppException } from '../../../../shared/http/app-exception';
import { RealtimeGateway } from '../../../../shared/realtime/realtime.gateway';
import { SupportTicketEntity } from '../../domain/support-ticket.entity';
import { SupportTicketRepositoryPort } from '../ports/support-ticket.repository.port';
import {
  AddTicketCommentUseCase,
  CreateSupportTicketUseCase,
  ListSupportTicketsUseCase,
  TransitionTicketStatusUseCase,
} from './support-ticket.use-cases';

const MINUTE = 60_000;
const T0 = new Date('2026-12-01T08:00:00Z');

/** In-memory adapter for the repository port: the use cases never know the difference. */
function inMemoryRepo(): SupportTicketRepositoryPort & {
  tickets: Map<string, SupportTicketEntity>;
} {
  const tickets = new Map<string, SupportTicketEntity>();
  return {
    tickets,
    create: (record) => {
      const ticket: SupportTicketEntity = {
        ...record,
        id: `t-${tickets.size + 1}`,
        status: 'OPEN',
        assigneeEmail: null,
        firstRespondedAt: null,
        resolvedAt: null,
        slaBreached: false,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      tickets.set(ticket.id, ticket);
      return Promise.resolve(ticket);
    },
    findById: (id) => Promise.resolve(tickets.get(id) ?? null),
    findPaginated: (filter) => {
      const items = [...tickets.values()].filter(
        (t) =>
          (!filter.userId || t.userId === filter.userId) &&
          (!filter.status || t.status === filter.status),
      );
      return Promise.resolve({ items, total: items.length });
    },
    updateTransition: (id, patch) => {
      const updated = {
        ...tickets.get(id)!,
        ...patch,
        updatedAt: new Date(),
      } as SupportTicketEntity;
      tickets.set(id, updated);
      return Promise.resolve(updated);
    },
    addComment: (data) => Promise.resolve({ ...data, id: 'c-1', createdAt: new Date() }),
    getSummaryByStatus: () => Promise.resolve({ OPEN: tickets.size }),
  };
}

function setup() {
  const repo = inMemoryRepo();
  const events = { emitNotification: jest.fn() };
  const realtime = events as unknown as RealtimeGateway;
  return {
    repo,
    events,
    create: new CreateSupportTicketUseCase(repo, realtime),
    transition: new TransitionTicketStatusUseCase(repo, realtime),
    list: new ListSupportTicketsUseCase(repo),
    comment: new AddTicketCommentUseCase(repo, realtime),
  };
}

describe('support ticket use cases', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(T0);
  });
  afterEach(() => jest.useRealTimers());

  it('derives SLA deadlines from the priority and normalizes the input', async () => {
    const { create, events } = setup();
    const ticket = await create.execute({
      userId: 'u-1',
      title: '  Gateway trả 502  ',
      description: ' upstream down ',
      category: 'billing',
      priority: 'URGENT',
    });
    expect(ticket).toMatchObject({ title: 'Gateway trả 502', category: 'BILLING', status: 'OPEN' });
    expect(ticket.code).toMatch(/^ITSM-2026-\d+$/);
    expect(ticket.slaResponseDueAt).toEqual(new Date(T0.getTime() + 15 * MINUTE));
    expect(ticket.slaResolutionDueAt).toEqual(new Date(T0.getTime() + 120 * MINUTE));
    expect(events.emitNotification).toHaveBeenCalledWith(
      'u-1',
      expect.objectContaining({ event: 'ticket:created' }),
    );
  });

  it('defaults to MEDIUM priority and the API_GATEWAY category', async () => {
    const { create } = setup();
    const ticket = await create.execute({ userId: 'u-1', title: 't', description: 'd' });
    expect(ticket).toMatchObject({ priority: 'MEDIUM', category: 'API_GATEWAY' });
  });

  it('records the first response on the first move out of OPEN', async () => {
    const { create, transition } = setup();
    const ticket = await create.execute({
      userId: 'u-1',
      title: 't',
      description: 'd',
      priority: 'HIGH',
    });
    jest.setSystemTime(new Date(T0.getTime() + 10 * MINUTE));
    const updated = await transition.execute({
      ticketId: ticket.id,
      nextStatus: 'IN_PROGRESS',
      assigneeEmail: 'agent@test',
    });
    expect(updated.firstRespondedAt).toEqual(new Date(T0.getTime() + 10 * MINUTE));
    expect(updated).toMatchObject({ assigneeEmail: 'agent@test', slaBreached: false });
  });

  it('flags a response SLA breach when the first answer comes after the deadline', async () => {
    const { create, transition } = setup();
    const ticket = await create.execute({
      userId: 'u-1',
      title: 't',
      description: 'd',
      priority: 'URGENT',
    });
    jest.setSystemTime(new Date(T0.getTime() + 20 * MINUTE)); // response SLA is 15 minutes
    const updated = await transition.execute({ ticketId: ticket.id, nextStatus: 'IN_PROGRESS' });
    expect(updated.slaBreached).toBe(true);
  });

  it('flags a resolution SLA breach when the ticket is resolved too late', async () => {
    const { create, transition } = setup();
    const ticket = await create.execute({
      userId: 'u-1',
      title: 't',
      description: 'd',
      priority: 'URGENT',
    });
    jest.setSystemTime(new Date(T0.getTime() + 5 * MINUTE));
    const answered = await transition.execute({ ticketId: ticket.id, nextStatus: 'IN_PROGRESS' });
    expect(answered.slaBreached).toBe(false);
    jest.setSystemTime(new Date(T0.getTime() + 3 * 60 * MINUTE)); // resolution SLA is 2 hours
    const resolved = await transition.execute({ ticketId: ticket.id, nextStatus: 'RESOLVED' });
    expect(resolved.slaBreached).toBe(true);
  });

  it('keeps the resolution time when a resolved ticket is closed, and clears it on reopen', async () => {
    const { create, transition } = setup();
    const ticket = await create.execute({ userId: 'u-1', title: 't', description: 'd' });
    jest.setSystemTime(new Date(T0.getTime() + 30 * MINUTE));
    const resolved = await transition.execute({ ticketId: ticket.id, nextStatus: 'RESOLVED' });
    jest.setSystemTime(new Date(T0.getTime() + 90 * MINUTE));
    const closed = await transition.execute({ ticketId: ticket.id, nextStatus: 'CLOSED' });
    expect(closed.resolvedAt).toEqual(resolved.resolvedAt);
    const reopened = await transition.execute({ ticketId: ticket.id, nextStatus: 'OPEN' });
    expect(reopened.resolvedAt).toBeNull();
  });

  it('tells the customer about a reply, never about an internal note or their own comment', async () => {
    const { create, comment, repo, events } = setup();
    const ticket = await create.execute({ userId: 'u-1', title: 'Lỗi 502', description: 'd' });
    events.emitNotification.mockClear();
    const addComment = jest.spyOn(repo, 'addComment');
    const staff = { userId: 's-1', email: 'agent@test', role: 'ADMIN', canModerate: true };
    const customer = { userId: 'u-1', email: 'dev@test', role: 'USER', canModerate: false };
    const add = (author: typeof staff, isInternal?: boolean) =>
      comment.execute({ ticketId: ticket.id, author, body: 'text', isInternal });

    await add(staff);
    await add(staff, true);
    await add(customer);
    expect(addComment.mock.calls.map(([, notify]) => notify)).toEqual([
      { userId: 'u-1', code: ticket.code, title: 'Lỗi 502' },
      undefined,
      undefined,
    ]);
    // The open console hears of the reply at once, and only of the reply.
    expect(events.emitNotification.mock.calls).toEqual([
      ['u-1', { event: 'ticket:replied', ticketCode: ticket.code }],
    ]);
  });

  it('rejects a transition the workflow does not allow', async () => {
    const { create, transition } = setup();
    const ticket = await create.execute({ userId: 'u-1', title: 't', description: 'd' });
    await transition.execute({ ticketId: ticket.id, nextStatus: 'CLOSED' });
    const attempt = transition.execute({ ticketId: ticket.id, nextStatus: 'IN_PROGRESS' });
    await expect(attempt).rejects.toBeInstanceOf(AppException);
    await expect(attempt).rejects.toMatchObject({
      response: { code: 'TICKET_INVALID_TRANSITION' },
    });
  });

  it('answers 404 when transitioning an unknown ticket', async () => {
    const { transition } = setup();
    await expect(
      transition.execute({ ticketId: 'nope', nextStatus: 'CLOSED' }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  describe('comments', () => {
    const customer = { userId: 'u-1', email: 'c@test', role: 'DEVELOPER', canModerate: false };
    const agent = { userId: 'a-1', email: 'a@test', role: 'SUPPORT', canModerate: true };

    it("hides another customer's ticket", async () => {
      const { create, comment } = setup();
      const ticket = await create.execute({ userId: 'u-2', title: 't', description: 'd' });
      await expect(
        comment.execute({ ticketId: ticket.id, author: customer, body: 'hi' }),
      ).rejects.toBeInstanceOf(NotFoundException);
    });

    it('never lets a customer post an internal note', async () => {
      const { create, comment } = setup();
      const ticket = await create.execute({ userId: 'u-1', title: 't', description: 'd' });
      const result = await comment.execute({
        ticketId: ticket.id,
        author: customer,
        body: ' hi ',
        isInternal: true,
      });
      expect(result).toMatchObject({ body: 'hi', isInternal: false });
    });

    it('lets staff comment on any ticket, internally if they want', async () => {
      const { create, comment } = setup();
      const ticket = await create.execute({ userId: 'u-2', title: 't', description: 'd' });
      const result = await comment.execute({
        ticketId: ticket.id,
        author: agent,
        body: 'note',
        isInternal: true,
      });
      expect(result.isInternal).toBe(true);
    });
  });

  it('counts the first public answer of staff as the response, but not an internal note', async () => {
    const { create, comment, list, repo } = setup();
    const ticket = await create.execute({ userId: 'u-1', title: 'a', description: 'b' });
    const staff = { userId: 's-1', email: 'staff@test', role: 'ADMIN', canModerate: true };
    const say = (author: typeof staff, isInternal = false) =>
      comment.execute({ ticketId: ticket.id, author, body: 'hi', isInternal });

    await say(staff, true);
    await say({ ...staff, userId: 'u-1', canModerate: false });
    expect(repo.tickets.get(ticket.id)!.firstRespondedAt).toBeNull();

    await say(staff);
    const first = repo.tickets.get(ticket.id)!.firstRespondedAt;
    expect(first).toBeInstanceOf(Date);
    expect(repo.tickets.get(ticket.id)!.status).toBe('OPEN');
    jest.setSystemTime(new Date(Date.now() + 5 * 60 * MINUTE)); // past the 4 h response time
    await say(staff);
    expect(repo.tickets.get(ticket.id)!.firstRespondedAt).toEqual(first);
    expect((await list.execute({})).items[0].slaBreached).toBe(false);
  });

  it('shows a ticket nobody answered as late once its deadline has passed', async () => {
    const { create, list } = setup();
    await create.execute({ userId: 'u-1', title: 'a', description: 'b', priority: 'URGENT' });
    expect((await list.execute({})).items[0].slaBreached).toBe(false);
    jest.setSystemTime(new Date(Date.now() + 16 * MINUTE));
    expect((await list.execute({})).items[0].slaBreached).toBe(true);
  });

  it('leaves internal notes out of a list unless the caller asks for them', async () => {
    const { repo, list } = setup();
    const find = jest.spyOn(repo, 'findPaginated');
    await list.execute({ userId: 'u-1' });
    await list.execute({ includeInternalNotes: true });
    expect(find.mock.calls.map(([filter]) => filter.includeInternalNotes)).toEqual([false, true]);
  });

  it('clamps paging parameters and returns the status summary', async () => {
    const { create, list } = setup();
    await create.execute({ userId: 'u-1', title: 't', description: 'd' });
    const result = await list.execute({ userId: 'u-1', page: -3, size: 1000 });
    expect(result).toMatchObject({ page: 0, size: 100, total: 1, summary: { OPEN: 1 } });
  });
});
