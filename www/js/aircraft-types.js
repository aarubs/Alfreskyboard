// ICAO aircraft type designator -> friendly display name.
// Unknown codes fall back to the adsbdb.com aircraft lookup, then to the raw code.
window.AIRCRAFT_TYPES = {
  // Airbus
  A19N: "Airbus A319neo", A20N: "Airbus A320neo", A21N: "Airbus A321neo",
  A318: "Airbus A318", A319: "Airbus A319", A320: "Airbus A320", A321: "Airbus A321",
  A306: "Airbus A300", A310: "Airbus A310",
  A332: "Airbus A330-200", A333: "Airbus A330-300", A337: "Airbus Beluga XL", A338: "Airbus A330-800", A339: "Airbus A330-900",
  A342: "Airbus A340-200", A343: "Airbus A340-300", A345: "Airbus A340-500", A346: "Airbus A340-600",
  A359: "Airbus A350-900", A35K: "Airbus A350-1000", A388: "Airbus A380",
  BCS1: "Airbus A220-100", BCS3: "Airbus A220-300",
  // Boeing
  B712: "Boeing 717", B732: "Boeing 737-200", B733: "Boeing 737-300", B734: "Boeing 737-400", B735: "Boeing 737-500",
  B736: "Boeing 737-600", B737: "Boeing 737-700", B738: "Boeing 737-800", B739: "Boeing 737-900",
  B37M: "Boeing 737 MAX 7", B38M: "Boeing 737 MAX 8", B39M: "Boeing 737 MAX 9", B3XM: "Boeing 737 MAX 10",
  B744: "Boeing 747-400", B748: "Boeing 747-8", B74F: "Boeing 747F",
  B752: "Boeing 757-200", B753: "Boeing 757-300",
  B762: "Boeing 767-200", B763: "Boeing 767-300", B764: "Boeing 767-400",
  B772: "Boeing 777-200", B77L: "Boeing 777-200LR", B773: "Boeing 777-300", B77W: "Boeing 777-300ER",
  B778: "Boeing 777-8", B779: "Boeing 777-9",
  B788: "Boeing 787-8", B789: "Boeing 787-9", B78X: "Boeing 787-10",
  // Embraer
  E135: "Embraer ERJ-135", E145: "Embraer ERJ-145", E170: "Embraer E170", E75L: "Embraer E175", E75S: "Embraer E175",
  E190: "Embraer E190", E195: "Embraer E195", E290: "Embraer E190-E2", E295: "Embraer E195-E2",
  E35L: "Embraer Legacy 600", E50P: "Embraer Phenom 100", E55P: "Embraer Phenom 300", E545: "Embraer Legacy 450", E550: "Embraer Praetor 600",
  // Bombardier / De Havilland / ATR
  CRJ1: "Bombardier CRJ100", CRJ2: "Bombardier CRJ200", CRJ7: "Bombardier CRJ700", CRJ9: "Bombardier CRJ900", CRJX: "Bombardier CRJ1000",
  DH8A: "Dash 8-100", DH8B: "Dash 8-200", DH8C: "Dash 8-300", DH8D: "Dash 8-400", DHC6: "DHC-6 Twin Otter", DHC7: "Dash 7",
  AT43: "ATR 42-300", AT45: "ATR 42-500", AT46: "ATR 42-600", AT72: "ATR 72", AT75: "ATR 72-500", AT76: "ATR 72-600",
  CL30: "Challenger 300", CL35: "Challenger 350", CL60: "Challenger 600", GL5T: "Global 5000", GLEX: "Global Express", GL7T: "Global 7500",
  LJ35: "Learjet 35", LJ45: "Learjet 45", LJ60: "Learjet 60", LJ75: "Learjet 75",
  // Other jets / bizjets
  C25A: "Cessna Citation CJ2", C25B: "Cessna Citation CJ3", C25C: "Cessna Citation CJ4", C525: "Cessna CitationJet",
  C56X: "Cessna Citation Excel", C560: "Cessna Citation V", C680: "Cessna Citation Sovereign", C68A: "Cessna Citation Latitude",
  C700: "Cessna Citation Longitude", C750: "Cessna Citation X",
  GLF4: "Gulfstream IV", GLF5: "Gulfstream V", GLF6: "Gulfstream G650", GA5C: "Gulfstream G500", GA6C: "Gulfstream G600",
  F2TH: "Dassault Falcon 2000", F900: "Dassault Falcon 900", FA7X: "Dassault Falcon 7X", FA8X: "Dassault Falcon 8X",
  PC12: "Pilatus PC-12", PC24: "Pilatus PC-24", SF50: "Cirrus Vision Jet", HDJT: "HondaJet",
  MD11: "McDonnell Douglas MD-11", MD82: "MD-82", MD83: "MD-83", MD88: "MD-88", MD90: "MD-90", DC10: "DC-10",
  SU95: "Sukhoi Superjet 100", C919: "COMAC C919", AN12: "Antonov An-12", A124: "Antonov An-124",
  // Military / transport
  C130: "Lockheed C-130", C30J: "Lockheed C-130J", C17: "Boeing C-17", K35R: "Boeing KC-135", A400: "Airbus A400M",
  // Light aircraft / turboprops
  C172: "Cessna 172", C182: "Cessna 182", C208: "Cessna Caravan", C210: "Cessna 210", BE20: "Beech King Air 200",
  BE35: "Beech Bonanza", BE36: "Beech Bonanza", BE9L: "Beech King Air 90", B350: "Beech King Air 350",
  P28A: "Piper Cherokee", PA31: "Piper Navajo", PA46: "Piper Malibu", SR22: "Cirrus SR22", SR20: "Cirrus SR20",
  DA40: "Diamond DA40", DA42: "Diamond DA42", TBM7: "Daher TBM 700", TBM9: "Daher TBM 900", SW4: "Fairchild Metro",
  // Helicopters
  EC35: "Airbus H135", EC45: "Airbus H145", EC30: "Airbus H130", AS50: "Airbus AS350", B06: "Bell 206", B407: "Bell 407",
  B429: "Bell 429", S76: "Sikorsky S-76", A139: "Leonardo AW139", R44: "Robinson R44", R22: "Robinson R22"
};
