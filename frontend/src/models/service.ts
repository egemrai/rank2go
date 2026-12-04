export type ServiceType = "currency" | "boost" | "account" | "coach";

export interface Service{
    _id: string,
    categoryName: string,
    serviceName: string,
    serviceType?: ServiceType,
}
