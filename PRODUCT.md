# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Hack Canada admins. They open Audit Logs to reconstruct a change and, on the same page, check for trouble. Other roles exist in the dashboard (organizer, mentor, volunteer, judge, hacker, unassigned). Logs stay closed to all of them.

## Product Purpose

Hackathon Control is the admin dashboard for running Hack Canada: participants, applications, and the event itself. Audit Logs exist so an admin can see who changed what, and what it was before and after, without leaving the tool that made the change. Success on that page is a reconstruction they can trust, with the security counts visible beside it.

## Positioning

The log is the record of actions taken inside this dashboard, tied to the admin who did them and to the hackathon record that changed. A neighboring hosting or analytics product does not have that actor, that before-and-after, or those records.

## Operating Context

Admins work in the dashboard across the event: applications and decisions, people and roles, RSVPs, check-ins, schedule, challenges, points, shop, banners, email, reimbursements, teams, and event config. Logs sit with event config under System. The page is used to answer "who did this, and what changed?" and to notice failed logins, unauthorized attempts, role changes to admin, bulk status updates, and other recorded errors.

## Capabilities and Constraints

The dashboard already does the jobs in the nav: home, statistics, application review, applications, teams, reimbursements, decisions, emails, RSVPs, check-ins, schedule, challenges, points, shop, banners, users, roles, reviewer stats, leaderboards, and event config.

An audit row stores: id, user id, action, entity type, entity id, previous value, new value, metadata, created at. The page also shows five counts, all computed from stored rows:

- Failed logins: session rows whose metadata contains "Failed login".
- Unauthorized attempts: metadata contains "Unauthorized".
- Role escalations: user rows whose new value contains `"role":"admin"`.
- Bulk updates: entity type `bulk-status-update`.
- Errors: metadata contains "Failed" or "error", excluding session rows so login failures are not counted twice.

Confirmed constraints:

- Admin-only. Other roles must not see logs.
- Every stored detail stays visible: actor, time, action, entity, id, previous value, new value, metadata, and the five counts.
- Stay factual. Do not invent incidents, counts, or explanations the log does not contain.

Application and user rows can link to their records. Other entity types have no such link today. Filters that exist: action, entity type, from date, to date, and text search. Pagination is 25 rows.

## Brand Commitments

The product name is Hackathon Control, the Hack Canada admin. Logo files live in `public/` (`hack-canada-logo.png`, `logo-circle.png`). No other brand commitment was set.

## Evidence on Hand

Real evidence is the live `auditLog` table and the counts derived from it. There are no sample incidents, testimonials, or benchmark numbers to design from. Future work must not invent any.

## Product Principles

- Change history is the job. The five counts are a side check on the same page, not a separate product.
- Show the record. A summary may sit in front of a row; the stored fields stay reachable.
- Say only what the row says. Plain language is welcome when it is a reading of stored fields, and nowhere else.
- Keep logs admin-only.
- This brief covers Hackathon Control only. The hacker portal, website, CTF, and judging app are out of scope.
