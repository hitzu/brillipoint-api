/**
 * Who the event gallery is meant for, set by staff in the event settings.
 *
 * - `private` (default): guests may open the full event gallery from
 *   `/mis-fotos`, e.g. a wedding where everyone knows each other.
 * - `public`: the guests do not know each other (expos, markets), so
 *   `/mis-fotos` does not offer any access to the event gallery.
 *
 * Only the entry points in `/mis-fotos` change: the gallery endpoints and
 * `/fiesta` behave the same in both modes. New modes are new values here.
 */
export enum GALLERY_VISIBILITY {
  PRIVATE = 'private',
  PUBLIC = 'public',
}
