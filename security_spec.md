# Adhyatm Niwas Security Specification

## Data Invariants
1. A booking must have a valid name, phone, and type.
2. Admins are looked up in the `admins` collection by their UID.
3. Users can create bookings but cannot read or list them unless they are admins.
4. Admins can read, update, and delete all bookings.
5. Nobody can modify the `createdAt` timestamp after creation.

## The Dirty Dozen Payloads
1. **Unauthenticated Write**: Create a booking without being signed in. (ALLOWED for public inquiries/visits)
2. **Identity Spoofing**: Try to create a booking as an admin when not an admin.
3. **Privilege Escalation**: Try to add oneself to the `admins` collection.
4. **Data Corruption**: Send a 2MB string as the `message`.
5. **Update Gap**: Try to update a booking's `name` without permission.
6. **Query Scraping**: Attempt to list all bookings without being an admin.
7. **Timestamp Tampering**: Try to set a future `createdAt` value.
8. **Enum Violation**: Set `status` to 'deleted' (not in enum).
9. **Path Injection**: Try to use a junk string as a booking ID.
10. **State Shortcut**: Try to move status from 'pending' directly to 'completed' without admin rights.
11. **PII Leak**: Non-admin trying to 'get' a specific booking ID they don't own (though they don't own bookings in this public-to-admin model).
12. **Admin Lockdown**: Try to delete the admin record.

## Test Runner (Logic Check)
- Public: `create` /bookings/ -> ALLOW
- Public: `read/list` /bookings/ -> DENY
- Admin: `read/list/update/delete` /bookings/ -> ALLOW
- Any: `write` /admins/ -> DENY
- Any: `read` /admins/ -> DENY (Owner can read self if we had users, but here it's just check `exists`)
