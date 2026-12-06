import { BadRequestException, Body, Controller, Delete, Get, Param, ParseIntPipe, Patch, Post, Query } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Permission } from '@bookorbit/types';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { RequirePermission } from '../../common/decorators/require-permission.decorator';
import type { RequestUser } from '../../common/types/request-user';
import { BookService } from '../book/book.service';
import { ANILIST_AUTHORIZE_URL } from './anilist.constants';
import { AnilistSettingsService } from './anilist-settings.service';
import { AnilistSyncService } from './anilist-sync.service';
import { LinkAnilistBookDto, SearchAnilistDto, UpdateAnilistBookSyncDto, UpsertAnilistSettingsDto, ValidateAnilistTokenDto } from './dto';

@Controller('anilist')
@RequirePermission(Permission.AnilistSync)
export class AnilistController {
  constructor(
    private readonly settingsService: AnilistSettingsService,
    private readonly syncService: AnilistSyncService,
    private readonly bookService: BookService,
    private readonly config: ConfigService,
  ) {}

  @Get('settings')
  getSettings(@CurrentUser() user: RequestUser) {
    return this.settingsService.getSettings(user.id);
  }

  @Patch('settings')
  upsertSettings(@CurrentUser() user: RequestUser, @Body() dto: UpsertAnilistSettingsDto) {
    return this.settingsService.upsertSettings(user.id, dto);
  }

  @Delete('settings')
  disconnectUser(@CurrentUser() user: RequestUser) {
    return this.settingsService.disconnectUser(user.id);
  }

  @Post('validate-token')
  validateToken(@CurrentUser() user: RequestUser, @Body() dto: ValidateAnilistTokenDto) {
    return this.settingsService.validateToken(user.id, dto.token);
  }

  @Get('auth-url')
  getAuthUrl() {
    const clientId = this.config.get<string>('app.anilistClientId');
    if (!clientId) return { url: null };
    const params = new URLSearchParams({ client_id: clientId, response_type: 'token' });
    return { url: `${ANILIST_AUTHORIZE_URL}?${params.toString()}` };
  }

  @Get('search')
  search(@CurrentUser() user: RequestUser, @Query() query: SearchAnilistDto) {
    if (!query.q.trim()) throw new BadRequestException('Search query is required');
    return this.syncService.search(user.id, query.q);
  }

  @Post('sync')
  syncAll(@CurrentUser() user: RequestUser) {
    return this.syncService.syncAll(user.id);
  }

  @Get('books')
  listLinkedBooks(@CurrentUser() user: RequestUser) {
    return this.syncService.listLinkedBooks(user.id);
  }

  @Patch('books/:bookId/link')
  async linkBook(@CurrentUser() user: RequestUser, @Param('bookId', ParseIntPipe) bookId: number, @Body() dto: LinkAnilistBookDto) {
    await this.bookService.verifyBookAccess(bookId, user);
    return this.syncService.linkBook(user.id, bookId, dto.mediaId, dto.linkSeries ?? false);
  }

  @Delete('books/:bookId/link')
  async unlinkBook(@CurrentUser() user: RequestUser, @Param('bookId', ParseIntPipe) bookId: number) {
    await this.bookService.verifyBookAccess(bookId, user);
    await this.syncService.unlinkBook(user.id, bookId);
    return { success: true };
  }

  @Get('books/:bookId/sync-state')
  async getBookSyncState(@CurrentUser() user: RequestUser, @Param('bookId', ParseIntPipe) bookId: number) {
    await this.bookService.verifyBookAccess(bookId, user);
    return this.syncService.getBookSyncState(user.id, bookId);
  }

  @Patch('books/:bookId/sync-state')
  async updateBookSyncState(@CurrentUser() user: RequestUser, @Param('bookId', ParseIntPipe) bookId: number, @Body() dto: UpdateAnilistBookSyncDto) {
    await this.bookService.verifyBookAccess(bookId, user);
    return this.syncService.setBookSyncEnabled(user.id, bookId, dto.syncEnabled);
  }

  @Post('books/:bookId/sync')
  async syncBook(@CurrentUser() user: RequestUser, @Param('bookId', ParseIntPipe) bookId: number) {
    await this.bookService.verifyBookAccess(bookId, user);
    const result = await this.syncService.syncBook(user.id, bookId);
    const state = await this.syncService.getBookSyncState(user.id, bookId);
    return { result, state };
  }
}
