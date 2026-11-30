import { z } from 'zod';
import { PhoneNumber } from './types';

export const Username = z
  .string()
  .min(3)
  .max(50)
  .regex(/^\w+$/, 'Letters, numbers and underscores only');

export const SocialSite = z.enum([
  'instagram',
  'twitter',
  'facebook',
  'tiktok',
  'youtube',
  'linkedin',
  'website',
]);

export const SocialLinks = z.partialRecord(SocialSite, z.string());

export const AccountType = z.literal(['standard', 'organizer', 'admin']);

export const SignupRequest = z.object({
  username: Username,
  email: z.email(),
  password: z.string().min(8).max(128),
});

export const LoginRequest = z.object({
  email: z.email(),
  password: z.string().min(1).max(128),
});

export const ForgotPasswordRequest = z.object({
  email: z.email(),
});

export const ResetPasswordRequest = z.object({
  token: z.string().min(1).max(2000),
  new_password: z.string().min(1).max(128),
});

export const ResetPasswordForm = z
  .object({
    new_password: z.string().min(1).max(128),
    confirm_password: z.string(),
  })
  .refine((f) => f.new_password === f.confirm_password, {
    message: 'Passwords must match',
  });

export const RoleUpdate = z.object({
  account_type: AccountType,
});

export const UserMe = z.object({
  id: z.guid(),
  username: z.string(),
  email: z.string(),
  phone_number: z.string().nullable(),
  account_type: z.string(),
  spark_rating: z.number().int(),
  created_at: z.coerce.date(),
  profile_picture_url: z.string().nullable(),
  social_links: SocialLinks.default({}),
});

export const AuthResponse = z.object({
  access_token: z.string(),
  token_type: z.string().default('bearer'),
  user: UserMe,
});

export const Profile = z.object({
  id: z.guid(),
  username: z.string(),
  is_organizer: z.boolean(),
  spark_rating: z.int(),
  profile_picture_url: z.string().nullable(),
  social_links: SocialLinks.default({}),
  member_since: z.coerce.date(),
  review_count: z.int(),
  events_hosted: z.int().nullable(),
});

export const ProfileUpdate = z.strictObject({
  username: Username.optional(),
  phone_number: PhoneNumber,
  profile_picture_url: z.string().max(500).nullable(),
  social_links: SocialLinks.nullable(),
});

export const PreferredTagsUpdate = z.strictObject({
  tag_ids: z.array(z.guid()).max(50),
});

export type AccountType = z.infer<typeof AccountType>;
export type SignupRequest = z.infer<typeof SignupRequest>;
export type LoginRequest = z.infer<typeof LoginRequest>;
export type ForgotPasswordRequest = z.infer<typeof ForgotPasswordRequest>;
export type ResetPasswordRequest = z.infer<typeof ResetPasswordRequest>;
export type RoleUpdate = z.infer<typeof RoleUpdate>;
export type UserMe = z.infer<typeof UserMe>;
export type AuthResponse = z.infer<typeof AuthResponse>;
export type Profile = z.infer<typeof Profile>;
export type ProfileUpdate = z.input<typeof ProfileUpdate>;
export type PreferredTagsUpdate = z.infer<typeof PreferredTagsUpdate>;
export type SocialSite = z.infer<typeof SocialSite>;
