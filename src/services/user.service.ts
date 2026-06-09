import { UserRepository } from '../repositories/user.repository';
import { User } from '@prisma/client';

export class UserService {
  private repository: UserRepository;

  constructor() {
    this.repository = new UserRepository();
  }

  public async findOrCreateUser(phoneNumber: string): Promise<User> {
    let user = await this.repository.findByPhone(phoneNumber);
    if (!user) {
      user = await this.repository.create({ phoneNumber });
    }
    return user;
  }
}
