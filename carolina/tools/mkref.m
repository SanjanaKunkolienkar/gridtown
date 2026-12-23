% Write carolina/tests/ref.json: MATPOWER's own answer, for the engine to check
% itself against, plus the piecewise-linear cost table the engine will use.
%   matlab -batch "run('D:/Github/gridtown/carolina/tools/mkref.m')"
addpath(genpath('C:/Program Files/MATLAB/matpower7.1'));
define_constants;
mpopt = mpoption('verbose', 0, 'out.all', 0, 'opf.dc.solver', 'MIPS');
here = fileparts(mfilename('fullpath'));
mpc = loadcase(fullfile(here, '..', '..', 'data', 'ACTIVSg500', 'case_ACTIVSg500.m'));

rq = rundcopf(mpc, mpopt);                       % as shipped, quadratic costs
on = find(mpc.gen(:,GEN_STATUS) > 0);

for NP = [5]
  m2 = mpc;
  m2.gencost = poly2pwl(mpc.gencost, mpc.gen(:,PMIN), mpc.gen(:,PMAX), NP);
  rp = rundcopf(m2, mpopt);
  dl = abs(rp.bus(:,LAM_P) - rq.bus(:,LAM_P));
  fprintf('%d-point pwl: cost %+.2f%%, LMP max diff $%.4f, median $%.4f, spread $%.2f vs $%.2f\n', ...
    NP, 100*(rp.f-rq.f)/rq.f, max(dl), median(dl), ...
    max(rp.bus(:,LAM_P))-min(rp.bus(:,LAM_P)), max(rq.bus(:,LAM_P))-min(rq.bus(:,LAM_P)));
end

NP = 5;
m2 = mpc;
m2.gencost = poly2pwl(mpc.gencost, mpc.gen(:,PMIN), mpc.gen(:,PMAX), NP);
r  = rundcopf(m2, mpopt);
mu = max(r.branch(:,MU_SF), r.branch(:,MU_ST));
live = find(mpc.branch(:,BR_STATUS) > 0);

ref = struct();
ref.npts   = NP;
ref.cost   = r.f;
ref.lam    = round(r.bus(:,LAM_P), 6)';
ref.pg     = round(r.gen(on,PG), 6)';
ref.flow   = round(r.branch(live,PF), 6)';
ref.mu     = round(mu(live), 6)';
% the pwl cost table the engine must use, one row of [p mw, cost $] pairs per unit
pw = m2.gencost(on, :);
ref.pwl = round(pw(:, 5:end), 6);
fid = fopen(fullfile(here, "..", "tests", "ref.json"), 'w');
fwrite(fid, jsonencode(ref));
fclose(fid);
fprintf('\nwrote ref.json: cost $%.2f/h, %d binding, LMP $%.2f-$%.2f\n', ...
  r.f, sum(mu > 1e-4), min(r.bus(:,LAM_P)), max(r.bus(:,LAM_P)));
