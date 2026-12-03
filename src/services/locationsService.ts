import { AVIV_CLIENT_ID } from "@/config/appConstants";
import { SERVICE_ENDPOINTS } from "@/config/serviceEndpoints";
import { createQueryCache, idsKey } from "@/infrastructure/queryCache";
import { serviceClient } from "@/infrastructure/serviceClient";
import type {
  GetLocationsAndVirtualLocationsRequest,
  GetLocationsAndVirtualLocationsResponse,
  WingLocationDto,
} from "@/types/organization.schema";

// המיקומים האחרונים לכל צירוף פנימיות, כמו ברשימת החניכים
const locationsCache = createQueryCache<number[], WingLocationDto[]>(idsKey);

/**
 * כל המיקומים והמיקומים הווירטואליים של הפנימיות. רשימת האגפים נשלחת ריקה (ספק 01 §6.2):
 * הפרוצדורה כוללת מיקום כשהפנימייה שלו או האגף שלו ברשימה, ולכן הפנימייה לבדה מחזירה את כל מיקומיה,
 * והצמצום לאגפים שנבחרו נעשה מקומית. שליחת האגף הווירטואלי 99999 הייתה מחזירה מיקומים של כל הפנימיות
 */
export async function getLocationsAndVirtualLocations(instituteIds: number[]): Promise<WingLocationDto[]> {
  const request: GetLocationsAndVirtualLocationsRequest = {
    clientIds: [AVIV_CLIENT_ID],
    instituteIds,
    wingIds: [],
  };
  const locations = await serviceClient.post<GetLocationsAndVirtualLocationsResponse>(
    SERVICE_ENDPOINTS.locations.getLocationsAndVirtualLocations,
    request,
  );
  locationsCache.set(instituteIds, locations);
  return locations;
}

/** המיקומים שכבר נטענו לפנימיות האלה, או null אם עוד לא נטענו */
export function getCachedLocations(instituteIds: number[]): WingLocationDto[] | null {
  return locationsCache.get(instituteIds);
}
