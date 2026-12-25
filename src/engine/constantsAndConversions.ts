export type ConstantCategory =
  | 'Universal'
  | 'Electromagnetic'
  | 'Atomic & Nuclear'
  | 'Physico-Chem'
  | 'Adopted Values'
  | 'Other';

export interface ConstantItem {
  num: string;
  symbol: string;
  name: string;
  value: string;
  unit: string;
  category: ConstantCategory;
}

export type ConversionCategory =
  | 'Length'
  | 'Area'
  | 'Volume'
  | 'Velocity'
  | 'Mass'
  | 'Temp'
  | 'Energy'
  | 'Power'
  | 'Pressure';

export interface ConversionItem {
  num: string;
  label: string;
  factor: string;
  /** Token inserted into calculator expression */
  insert: string;
  category: ConversionCategory;
}

export const CONSTANT_CATEGORIES: ConstantCategory[] = [
  'Universal',
  'Electromagnetic',
  'Atomic & Nuclear',
  'Physico-Chem',
  'Adopted Values',
  'Other',
];

export const CONVERSION_CATEGORIES: ConversionCategory[] = [
  'Length',
  'Area',
  'Volume',
  'Mass',
  'Velocity',
  'Pressure',
  'Energy',
  'Power',
  'Temp',
];

// All 47 Casio fx-570/991EX Scientific Constants (CODATA 2010, manual p. 44 / PDF p. 45)
// Grouped: Universal (9), Electromagnetic (7), Atomic & Nuclear (17), Physico-Chem (9), Adopted Values (4), Other (1)
export const CONSTANTS_47: ConstantItem[] = [
  // 1: Universal (9)
  { num: '01', symbol: 'h', name: 'Planck constant', value: '6.62606957e-34', unit: 'J·s', category: 'Universal' },
  { num: '02', symbol: 'ħ', name: 'Reduced Planck constant', value: '1.05457173e-34', unit: 'J·s', category: 'Universal' },
  { num: '03', symbol: 'c0', name: 'Speed of light in vacuum', value: '299792458', unit: 'm/s', category: 'Universal' },
  { num: '04', symbol: 'ε0', name: 'Electric constant (permittivity)', value: '8.85418782e-12', unit: 'F/m', category: 'Universal' },
  { num: '05', symbol: 'μ0', name: 'Magnetic constant (permeability)', value: '1.25663706e-6', unit: 'N/A²', category: 'Universal' },
  { num: '06', symbol: 'Z0', name: 'Characteristic impedance of vacuum', value: '376.730313461', unit: 'Ω', category: 'Universal' },
  { num: '07', symbol: 'G', name: 'Newtonian constant of gravitation', value: '6.67384e-11', unit: 'm³/kg·s²', category: 'Universal' },
  { num: '08', symbol: 'lP', name: 'Planck length', value: '1.616199e-35', unit: 'm', category: 'Universal' },
  { num: '09', symbol: 'tP', name: 'Planck time', value: '5.39106e-44', unit: 's', category: 'Universal' },

  // 2: Electromagnetic (7)
  { num: '10', symbol: 'μN', name: 'Nuclear magneton', value: '5.05078353e-27', unit: 'J/T', category: 'Electromagnetic' },
  { num: '11', symbol: 'μB', name: 'Bohr magneton', value: '9.27400968e-24', unit: 'J/T', category: 'Electromagnetic' },
  { num: '12', symbol: 'e', name: 'Elementary charge', value: '1.60217657e-19', unit: 'C', category: 'Electromagnetic' },
  { num: '13', symbol: 'Φ0', name: 'Magnetic flux quantum', value: '2.06783376e-15', unit: 'Wb', category: 'Electromagnetic' },
  { num: '14', symbol: 'G0', name: 'Conductance quantum', value: '7.74809173e-5', unit: 'S', category: 'Electromagnetic' },
  { num: '15', symbol: 'KJ', name: 'Josephson constant', value: '4.83597870e14', unit: 'Hz/V', category: 'Electromagnetic' },
  { num: '16', symbol: 'RK', name: 'von Klitzing constant', value: '25812.8074434', unit: 'Ω', category: 'Electromagnetic' },

  // 3: Atomic & Nuclear (17)
  { num: '17', symbol: 'mp', name: 'Proton mass', value: '1.67262178e-27', unit: 'kg', category: 'Atomic & Nuclear' },
  { num: '18', symbol: 'mn', name: 'Neutron mass', value: '1.67492735e-27', unit: 'kg', category: 'Atomic & Nuclear' },
  { num: '19', symbol: 'me', name: 'Electron mass', value: '9.10938291e-31', unit: 'kg', category: 'Atomic & Nuclear' },
  { num: '20', symbol: 'mμ', name: 'Muon mass', value: '1.88353148e-28', unit: 'kg', category: 'Atomic & Nuclear' },
  { num: '21', symbol: 'a0', name: 'Bohr radius', value: '5.29177211e-11', unit: 'm', category: 'Atomic & Nuclear' },
  { num: '22', symbol: 'α', name: 'Fine-structure constant', value: '7.29735257e-3', unit: '', category: 'Atomic & Nuclear' },
  { num: '23', symbol: 're', name: 'Classical electron radius', value: '2.81794033e-15', unit: 'm', category: 'Atomic & Nuclear' },
  { num: '24', symbol: 'λC', name: 'Compton wavelength', value: '2.42631024e-12', unit: 'm', category: 'Atomic & Nuclear' },
  { num: '25', symbol: 'γp', name: 'Proton gyromagnetic ratio', value: '2.67522201e8', unit: 's⁻¹T⁻¹', category: 'Atomic & Nuclear' },
  { num: '26', symbol: 'λCp', name: 'Proton Compton wavelength', value: '1.32140986e-15', unit: 'm', category: 'Atomic & Nuclear' },
  { num: '27', symbol: 'λCn', name: 'Neutron Compton wavelength', value: '1.31959091e-15', unit: 'm', category: 'Atomic & Nuclear' },
  { num: '28', symbol: 'R∞', name: 'Rydberg constant', value: '10973731.5685', unit: 'm⁻¹', category: 'Atomic & Nuclear' },
  { num: '29', symbol: 'μp', name: 'Proton magnetic moment', value: '1.41060674e-26', unit: 'J/T', category: 'Atomic & Nuclear' },
  { num: '30', symbol: 'μe', name: 'Electron magnetic moment', value: '-9.28476430e-24', unit: 'J/T', category: 'Atomic & Nuclear' },
  { num: '31', symbol: 'μn', name: 'Neutron magnetic moment', value: '-9.6623647e-27', unit: 'J/T', category: 'Atomic & Nuclear' },
  { num: '32', symbol: 'μμ', name: 'Muon magnetic moment', value: '-4.49044807e-26', unit: 'J/T', category: 'Atomic & Nuclear' },
  { num: '33', symbol: 'mτ', name: 'Tau mass', value: '3.16747e-27', unit: 'kg', category: 'Atomic & Nuclear' },

  // 4: Physico-Chem (9)
  { num: '34', symbol: 'u', name: 'Atomic mass constant', value: '1.66053892e-27', unit: 'kg', category: 'Physico-Chem' },
  { num: '35', symbol: 'F', name: 'Faraday constant', value: '96485.3365', unit: 'C/mol', category: 'Physico-Chem' },
  { num: '36', symbol: 'NA', name: 'Avogadro constant', value: '6.02214129e23', unit: 'mol⁻¹', category: 'Physico-Chem' },
  { num: '37', symbol: 'k', name: 'Boltzmann constant', value: '1.3806488e-23', unit: 'J/K', category: 'Physico-Chem' },
  { num: '38', symbol: 'Vm', name: 'Molar volume of ideal gas', value: '0.022710953', unit: 'm³/mol', category: 'Physico-Chem' },
  { num: '39', symbol: 'R', name: 'Molar gas constant', value: '8.3144621', unit: 'J/mol·K', category: 'Physico-Chem' },
  { num: '40', symbol: 'c1', name: 'First radiation constant', value: '3.74177153e-16', unit: 'W·m²', category: 'Physico-Chem' },
  { num: '41', symbol: 'c2', name: 'Second radiation constant', value: '0.01438777', unit: 'm·K', category: 'Physico-Chem' },
  { num: '42', symbol: 'σ', name: 'Stefan-Boltzmann constant', value: '5.670373e-8', unit: 'W/m²K⁴', category: 'Physico-Chem' },

  // 5: Adopted Values (4)
  { num: '43', symbol: 'g', name: 'Standard acceleration of gravity', value: '9.80665', unit: 'm/s²', category: 'Adopted Values' },
  { num: '44', symbol: 'atm', name: 'Standard atmosphere', value: '101325', unit: 'Pa', category: 'Adopted Values' },
  { num: '45', symbol: 'RK-90', name: 'Conventional von Klitzing const', value: '25812.807', unit: 'Ω', category: 'Adopted Values' },
  { num: '46', symbol: 'KJ-90', name: 'Conventional Josephson const', value: '4.835979e14', unit: 'Hz/V', category: 'Adopted Values' },

  // 6: Other (1)
  { num: '47', symbol: 't', name: 'Celsius temperature (0°C)', value: '273.15', unit: 'K', category: 'Other' },
];

// All 40 Casio fx-570/991EX Metric Conversions (NIST SP 811, manual p. 44 / PDF p. 45)
// Grouped: Length (12), Area (2), Volume (4), Mass (4), Velocity (2), Pressure (8), Energy (4), Power (2), Temp (2)
export const CONVERSIONS_40: ConversionItem[] = [
  { num: '01', label: 'in → cm', factor: '× 2.54', insert: ' in to cm', category: 'Length' },
  { num: '02', label: 'cm → in', factor: '÷ 2.54', insert: ' cm to in', category: 'Length' },
  { num: '03', label: 'ft → m', factor: '× 0.3048', insert: ' ft to m', category: 'Length' },
  { num: '04', label: 'm → ft', factor: '÷ 0.3048', insert: ' m to ft', category: 'Length' },
  { num: '05', label: 'yd → m', factor: '× 0.9144', insert: ' yd to m', category: 'Length' },
  { num: '06', label: 'm → yd', factor: '÷ 0.9144', insert: ' m to yd', category: 'Length' },
  { num: '07', label: 'mile → km', factor: '× 1.609344', insert: ' mi to km', category: 'Length' },
  { num: '08', label: 'km → mile', factor: '÷ 1.609344', insert: ' km to mi', category: 'Length' },
  { num: '09', label: 'n mile → m', factor: '× 1852', insert: ' * 1852', category: 'Length' },
  { num: '10', label: 'm → n mile', factor: '÷ 1852', insert: ' / 1852', category: 'Length' },
  { num: '11', label: 'pc → km', factor: '× 3.08568e13', insert: ' * 3.08567758e13', category: 'Length' },
  { num: '12', label: 'km → pc', factor: '÷ 3.08568e13', insert: ' / 3.08567758e13', category: 'Length' },
  { num: '13', label: 'acre → m²', factor: '× 4046.856', insert: ' acre to m^2', category: 'Area' },
  { num: '14', label: 'm² → acre', factor: '÷ 4046.856', insert: ' m^2 to acre', category: 'Area' },
  { num: '15', label: 'gal(US) → L', factor: '× 3.785412', insert: ' gallon to L', category: 'Volume' },
  { num: '16', label: 'L → gal(US)', factor: '÷ 3.785412', insert: ' L to gallon', category: 'Volume' },
  { num: '17', label: 'gal(UK) → L', factor: '× 4.54609', insert: ' * 4.54609', category: 'Volume' },
  { num: '18', label: 'L → gal(UK)', factor: '÷ 4.54609', insert: ' / 4.54609', category: 'Volume' },
  { num: '19', label: 'oz → g', factor: '× 28.34952', insert: ' oz to g', category: 'Mass' },
  { num: '20', label: 'g → oz', factor: '÷ 28.34952', insert: ' g to oz', category: 'Mass' },
  { num: '21', label: 'lb → kg', factor: '× 0.4535924', insert: ' lb to kg', category: 'Mass' },
  { num: '22', label: 'kg → lb', factor: '÷ 0.4535924', insert: ' kg to lb', category: 'Mass' },
  { num: '23', label: 'km/h → m/s', factor: '÷ 3.6', insert: ' km/h to m/s', category: 'Velocity' },
  { num: '24', label: 'm/s → km/h', factor: '× 3.6', insert: ' m/s to km/h', category: 'Velocity' },
  { num: '25', label: 'atm → Pa', factor: '× 101325', insert: ' atm to Pa', category: 'Pressure' },
  { num: '26', label: 'Pa → atm', factor: '÷ 101325', insert: ' Pa to atm', category: 'Pressure' },
  { num: '27', label: 'mmHg → Pa', factor: '× 133.3224', insert: ' mmHg to Pa', category: 'Pressure' },
  { num: '28', label: 'Pa → mmHg', factor: '÷ 133.3224', insert: ' Pa to mmHg', category: 'Pressure' },
  { num: '29', label: 'kgf/cm² → Pa', factor: '× 98066.5', insert: ' * 98066.5', category: 'Pressure' },
  { num: '30', label: 'Pa → kgf/cm²', factor: '÷ 98066.5', insert: ' / 98066.5', category: 'Pressure' },
  { num: '31', label: 'lbf/in² → kPa', factor: '× 6.894757', insert: ' psi to kPa', category: 'Pressure' },
  { num: '32', label: 'kPa → lbf/in²', factor: '÷ 6.894757', insert: ' kPa to psi', category: 'Pressure' },
  { num: '33', label: 'kgf·m → J', factor: '× 9.80665', insert: ' * 9.80665', category: 'Energy' },
  { num: '34', label: 'J → kgf·m', factor: '÷ 9.80665', insert: ' / 9.80665', category: 'Energy' },
  { num: '35', label: 'J → cal', factor: '÷ 4.184', insert: ' / 4.184', category: 'Energy' },
  { num: '36', label: 'cal → J', factor: '× 4.184', insert: ' * 4.184', category: 'Energy' },
  { num: '37', label: 'hp → kW', factor: '× 0.7457', insert: ' hp to kW', category: 'Power' },
  { num: '38', label: 'kW → hp', factor: '÷ 0.7457', insert: ' kW to hp', category: 'Power' },
  { num: '39', label: '°F → °C', factor: '(F−32)×5/9', insert: ' degF to degC', category: 'Temp' },
  { num: '40', label: '°C → °F', factor: 'C×9/5+32', insert: ' degC to degF', category: 'Temp' },
];
