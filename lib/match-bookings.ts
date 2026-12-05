export function isBookingEvent(eventType: string) {
  return ["yellow_card", "second_yellow", "red_card"].includes(eventType);
}

export function isCoachRole(role: string) {
  return ["coach", "headcoach", "interimcoach"].includes(role.trim().toLowerCase().replace(/[ _-]/g, ""));
}
