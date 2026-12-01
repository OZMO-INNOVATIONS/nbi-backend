import { BadRequestException } from '@nestjs/common';
import { InstitutionsService } from './institutions.service';

describe('InstitutionsService', () => {
  let service: InstitutionsService;
  const mockRepo = {
    searchInstitutions: jest.fn(),
    findByIdWithClasses: jest.fn(),
    findUserSubscriptionsWithDetails: jest.fn(),
  };
  const mockPrisma = {
    institution: { findMany: jest.fn(), findFirst: jest.fn() },
    userInstitutionSubscription: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      upsert: jest.fn(),
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const mockAuditService = { log: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new InstitutionsService(
      mockRepo as never,
      mockPrisma as never,
      mockAuditService as never,
    );
  });

  it('validates that selectedClass belongs to the institution', async () => {
    mockPrisma.institution.findMany.mockResolvedValue([
      {
        id: 'inst-1',
        name: 'KV Pangode',
        classes: [{ id: 'c1', name: '10' }],
        divisions: [{ id: 'd1', name: 'A' }],
      },
    ]);

    await expect(
      service.saveClassDivisionConfigs('usr-1', {
        configs: [
          {
            institutionId: 'inst-1',
            selectedClass: '99',
            selectedDivision: 'A',
          },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('saves valid class & division selections inside transaction', async () => {
    mockPrisma.institution.findMany.mockResolvedValue([
      {
        id: 'inst-1',
        name: 'KV Pangode',
        classes: [{ id: 'c1', name: '10' }],
        divisions: [{ id: 'd1', name: 'A' }],
      },
    ]);
    mockPrisma.$transaction.mockImplementation(async (cb) => {
      const tx = {
        userInstitutionSubscription: { upsert: jest.fn() },
      };
      return cb(tx);
    });
    mockRepo.findUserSubscriptionsWithDetails.mockResolvedValue([
      {
        selectedClass: '10',
        selectedDivision: 'A',
        institution: {
          id: 'inst-1',
          name: 'KV Pangode',
          crestUrl: null,
          classes: [{ name: '10' }],
          divisions: [{ name: 'A' }],
        },
      },
    ]);

    const res = await service.saveClassDivisionConfigs('usr-1', {
      configs: [
        { institutionId: 'inst-1', selectedClass: '10', selectedDivision: 'A' },
      ],
    });

    expect(res).toHaveLength(1);
    expect(res[0].selectedClass).toBe('10');
    expect(res[0].selectedDivision).toBe('A');
  });
});
