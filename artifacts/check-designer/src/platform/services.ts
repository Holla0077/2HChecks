import type { ApplicationServices } from "./contracts";

let services: ApplicationServices;

export function configureServices(config: ApplicationServices) {
  services = config;
}

export function applicationServices(): ApplicationServices {
  return services;
}
