import { ConflictException } from '@nestjs/common';
import { WorkspacesService } from './workspaces.service';

describe('WorkspacesService', () => {
  let service: WorkspacesService;
  const mockRepo = {
    findByWorkspaceName: jest.fn(),
    findByInstitutionCode: jest.fn(),
    findUserWorkspaces: jest.fn(),
    findWorkspaceById: jest.fn(),
    createWorkspaceWithInstitution: jest.fn(),
  };
  const mockMediaService = { uploadFile: jest.fn() };
  const mockPrisma = {
    workspace: { findMany: jest.fn() },
    user: { findUnique: jest.fn() },
    workspaceMember: { upsert: jest.fn(), findUnique: jest.fn(), update: jest.fn() },
  };
  const mockAuditService = { log: jest.fn() };

  beforeEach(() => {
    jest.clearAllMocks();
    service = new WorkspacesService(
      mockRepo as never,
      mockMediaService as never,
      mockPrisma as never,
      mockAuditService as never,
    );
  });

  it('returns available=true when workspace slug is unused', async () => {
    mockRepo.findByWorkspaceName.mockResolvedValue(null);
    const res = await service.checkSubdomain('Oxford High School');
    expect(res).toEqual({
      workspaceName: 'oxford-high-school',
      available: true,
      suggestedAlternatives: [],
    });
  });

  it('returns suggested alternatives when workspace slug is taken', async () => {
    mockRepo.findByWorkspaceName.mockResolvedValue({ id: 'w1', workspaceName: 'oxford' });
    mockPrisma.workspace.findMany.mockResolvedValue([{ workspaceName: 'oxford-official' }]);

    const res = await service.checkSubdomain('oxford');
    expect(res.available).toBe(false);
    expect(res.suggestedAlternatives).toEqual(['oxford-india', 'oxford-1']);
  });

  it('throws ConflictException when institutionCode already exists', async () => {
    mockRepo.findByWorkspaceName.mockResolvedValue(null);
    mockRepo.findByInstitutionCode.mockResolvedValue({ id: 'w1', institutionCode: 'NBI-1' });

    await expect(
      service.createWorkspace('usr-1', {
        institutionName: 'Oxford',
        workspaceName: 'oxford-high',
        institutionType: 'Higher Secondary School',
        institutionCode: 'NBI-1',
        adminFullName: 'Admin',
        adminDesignation: 'Principal',
        adminEmail: 'a@b.com',
        adminMobile: '9876543210',
      }),
    ).rejects.toThrow(ConflictException);
  });
});
