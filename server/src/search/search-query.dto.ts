import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Length, Max, Min } from 'class-validator';

const trim = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class SuggestQueryDto {
  @Transform(trim)
  @IsString()
  @Length(1, 100)
  q!: string;
}

export class SearchQueryDto extends SuggestQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  page = 1;
}
