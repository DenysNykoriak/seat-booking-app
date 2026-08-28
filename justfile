create-cluster:
    kind create cluster --config iac/cluster.yaml

delete-cluster:
    kind delete cluster --name seat-booking-cluster

get-kubeconfig:
    kind get kubeconfig --name seat-booking-cluster > kubeconfig.yaml
