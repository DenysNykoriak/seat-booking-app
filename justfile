set windows-shell := ["powershell.exe", "-NoLogo", "-Command"]

create-cluster:
    kind create cluster --config iac/cluster.yaml

delete-cluster:
    kind delete cluster --name seat-booking-cluster
