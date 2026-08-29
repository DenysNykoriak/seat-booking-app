import { IsString, IsNotEmpty } from 'class-validator';

export class BookDto {
  @IsString()
  @IsNotEmpty()
  userId!: string;
}
