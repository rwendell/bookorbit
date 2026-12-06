import { IsBoolean, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class UpsertAnilistSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  accessToken?: string;

  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @IsOptional()
  @IsBoolean()
  autoSyncOnStatusChange?: boolean;

  @IsOptional()
  @IsBoolean()
  autoSyncOnProgressUpdate?: boolean;

  @IsOptional()
  @IsBoolean()
  autoSyncOnRatingChange?: boolean;
}

export class ValidateAnilistTokenDto {
  @IsOptional()
  @IsString()
  @MaxLength(4096)
  token?: string;
}

export class SearchAnilistDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  q!: string;
}

export class LinkAnilistBookDto {
  @IsInt()
  @Min(1)
  mediaId!: number;

  @IsOptional()
  @IsBoolean()
  linkSeries?: boolean;
}

export class UpdateAnilistBookSyncDto {
  @IsBoolean()
  syncEnabled!: boolean;
}
