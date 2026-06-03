export interface CreateUserInput {
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  role?: 'admin' | 'customer' | 'vendor';
  emailVerifyToken?: string;
}
