import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/auth.guard';
import { CreateMediaPostDto } from './dto/create-media-post.dto';
import { MediaService, UploadedMediaFile } from './media.service';

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_PROFILE_PHOTO_BYTES = 5 * 1024 * 1024;

@Controller('media')
@UseGuards(JwtAuthGuard)
export class MediaController {
  constructor(private readonly mediaService: MediaService) {}

  @Post('posts')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES } }))
  createPost(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: UploadedMediaFile,
    @Body() dto: CreateMediaPostDto,
  ) {
    return this.mediaService.createPost(userId, file, dto.caption);
  }

  @Get('feed')
  getFeed() {
    return this.mediaService.getFeed();
  }

  @Get('users/:userId')
  getUserPosts(@CurrentUser('id') viewerId: string, @Param('userId') userId: string) {
    return this.mediaService.getUserPosts(userId, viewerId);
  }

  @Post('profile/avatar')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_PROFILE_PHOTO_BYTES } }))
  updateAvatar(
    @CurrentUser('id') userId: string,
    @UploadedFile() file: UploadedMediaFile,
  ) {
    return this.mediaService.updateAvatar(userId, file);
  }
}
