import { Controller, Post } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Controller('admin')
export class AdminController {
  constructor(private readonly prisma: PrismaService) {}

  // Dev only: wipe every booking so the lab can be re-run from a clean slate.
  @Post('reset')
  async reset() {
    const { count } = await this.prisma.booking.deleteMany();
    return { deletedBookings: count };
  }
}
