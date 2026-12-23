import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { MediaType } from '@prisma/client';
import axios from 'axios';
import { createHash } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';

const MAX_VIDEO_BYTES = 10 * 1024 * 1024;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const VIDEO_TYPES = new Set(['video/mp4', 'video/webm']);

export interface UploadedMediaFile {
  buffer: Buffer;
  mimetype: string;
  size: number;
}

interface CloudinaryUpload {
  secure_url: string;
  public_id: string;
}

@Injectable()
export class MediaService {
  private readonly logger = new Logger(MediaService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async updateAvatar(userId: string, file?: UploadedMediaFile) {
    this.validateImage(file, MAX_IMAGE_BYTES);
    const uploaded = await this.uploadToCloudinary(file, 'introvert-corner/avatars', 'image');
    return this.prisma.profile.upsert({
      where: { userId },
      create: { userId, avatarUrl: uploaded.secure_url },
      update: { avatarUrl: uploaded.secure_url },
      select: { avatarUrl: true },
    });
  }

  async createPost(userId: string, file: UploadedMediaFile | undefined, caption?: string) {
    if (!file) throw new BadRequestException('Choose a photo or short video to post');
    const resourceType = this.validatePostFile(file);
    const uploaded = await this.uploadToCloudinary(file, 'introvert-corner/posts', resourceType);
    return this.prisma.mediaPost.create({
      data: {
        userId,
        caption: caption?.trim() || null,
        mediaUrl: uploaded.secure_url,
        publicId: uploaded.public_id,
        mediaType: resourceType === 'video' ? MediaType.VIDEO : MediaType.IMAGE,
        fileSize: file.size,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
      },
    });
  }

  async getFeed() {
    return this.prisma.mediaPost.findMany({
      where: { user: { isActive: true, isEmailVerified: true } },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 30,
    });
  }

  async getUserPosts(userId: string, viewerId: string) {
    const profile = await this.prisma.profile.findUnique({
      where: { userId },
      select: { isPublic: true },
    });
    if (!profile) throw new NotFoundException('User not found');
    if (!profile.isPublic && userId !== viewerId) throw new NotFoundException('User not found');

    return this.prisma.mediaPost.findMany({
      where: { userId, user: { isActive: true, isEmailVerified: true } },
      include: {
        user: {
          select: {
            id: true,
            username: true,
            displayName: true,
            profile: { select: { avatarUrl: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
  }

  private validateImage(file: UploadedMediaFile | undefined, maxBytes: number): asserts file is UploadedMediaFile {
    if (!file) throw new BadRequestException('Choose an image to upload');
    if (!IMAGE_TYPES.has(file.mimetype)) {
      throw new BadRequestException('Profile photos must be JPG, PNG, or WebP images');
    }
    if (file.size > maxBytes) throw new BadRequestException('Profile photos must be 5 MB or smaller');
  }

  private validatePostFile(file: UploadedMediaFile | undefined): 'image' | 'video' {
    if (!file) throw new BadRequestException('Choose a photo or short video to post');
    if (file.size > MAX_VIDEO_BYTES) throw new BadRequestException('Photos and videos must be 10 MB or smaller');
    if (IMAGE_TYPES.has(file.mimetype)) return 'image';
    if (VIDEO_TYPES.has(file.mimetype)) return 'video';
    throw new BadRequestException('Posts must be JPG, PNG, WebP, MP4, or WebM files');
  }

  private async uploadToCloudinary(file: UploadedMediaFile, folder: string, resourceType: 'image' | 'video') {
    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME');
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY');
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET');
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ServiceUnavailableException('Media uploads are not configured');
    }

    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signaturePayload = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
    const signature = createHash('sha1').update(signaturePayload).digest('hex');
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(file.buffer)], { type: file.mimetype }), 'upload');
    form.append('api_key', apiKey);
    form.append('timestamp', timestamp);
    form.append('folder', folder);
    form.append('signature', signature);

    try {
      const response = await axios.post<CloudinaryUpload>(
        `https://api.cloudinary.com/v1_1/${encodeURIComponent(cloudName)}/${resourceType}/upload`,
        form,
        { timeout: 30_000 },
      );
      if (!response.data.secure_url || !response.data.public_id) {
        throw new Error('Cloudinary returned an incomplete upload response');
      }
      return response.data;
    } catch (error) {
      const status = axios.isAxiosError(error) ? error.response?.status : undefined;
      this.logger.error(`Cloudinary ${resourceType} upload failed${status ? ` (HTTP ${status})` : ''}`);
      throw new BadGatewayException('Media upload failed. Please try again.');
    }
  }
}
