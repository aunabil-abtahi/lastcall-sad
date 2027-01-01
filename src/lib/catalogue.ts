/**
 * Extra condition for every query on `view_public_catalogue vc`: listings of suspended or
 * blocked sellers stay hidden until the account is active again.
 */
export const ACTIVE_SELLER_CONDITION = `EXISTS (
  SELECT 1 FROM public.users seller
  WHERE seller.id = vc.seller_id AND seller.account_status = 'active'
)`;
