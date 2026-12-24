import { NotFoundException } from '@nestjs/common';
import { CommentsService } from './comments.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';

describe('CommentsService reactions', () => {
  const prisma = {
    blog: { findUnique: jest.fn() },
    comment: { findUnique: jest.fn() },
    like: { findUnique: jest.fn(), create: jest.fn(), delete: jest.fn(), findMany: jest.fn() },
  };
  const service = new CommentsService(
    prisma as unknown as PrismaService,
    {} as NotificationsService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('lets a user like their own comment', async () => {
    prisma.comment.findUnique.mockResolvedValue({ id: 'comment1' });
    prisma.like.findUnique.mockResolvedValue(null);
    prisma.like.create.mockResolvedValue({ id: 'like1' });

    await expect(service.toggleLike('comment1', 'author1')).resolves.toEqual({ liked: true });
    expect(prisma.like.create).toHaveBeenCalledWith({
      data: { userId: 'author1', commentId: 'comment1' },
    });
  });

  it('removes the user’s existing comment like on the next toggle', async () => {
    prisma.comment.findUnique.mockResolvedValue({ id: 'comment1' });
    prisma.like.findUnique.mockResolvedValue({ id: 'like1' });
    prisma.like.delete.mockResolvedValue({});

    await expect(service.toggleLike('comment1', 'user1')).resolves.toEqual({ liked: false });
    expect(prisma.like.delete).toHaveBeenCalledWith({
      where: { userId_commentId: { userId: 'user1', commentId: 'comment1' } },
    });
  });

  it('rejects reactions for missing comments', async () => {
    prisma.comment.findUnique.mockResolvedValue(null);

    await expect(service.toggleLike('missing', 'user1')).rejects.toThrow(NotFoundException);
    expect(prisma.like.create).not.toHaveBeenCalled();
  });

  it('returns only the current user’s comment likes for a blog', async () => {
    prisma.blog.findUnique.mockResolvedValue({ id: 'blog1' });
    prisma.like.findMany.mockResolvedValue([{ commentId: 'comment1' }, { commentId: null }]);

    await expect(service.getLikedCommentIds('blog1', 'user1')).resolves.toEqual(['comment1']);
    expect(prisma.like.findMany).toHaveBeenCalledWith({
      where: { userId: 'user1', comment: { blogId: 'blog1' } },
      select: { commentId: true },
    });
  });
});
